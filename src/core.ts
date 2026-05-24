import { v4 as uuidv4 } from 'uuid';
import { EventEmitter } from 'events';

/**
 * CORE TYPES & INTERFACES
 */

export enum NegotiationState {
  INITIALIZED = 'INITIALIZED',
  PROPOSED = 'PROPOSED',
  COUNTER_PROPOSED = 'COUNTER_PROPOSED',
  NEGOTIATING = 'NEGOTIATING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  WITHDRAWN = 'WITHDRAWN',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED'
}

export enum MessageType {
  PROPOSAL = 'PROPOSAL',
  COUNTER_PROPOSAL = 'COUNTER_PROPOSAL',
  ACCEPT = 'ACCEPT',
  REJECT = 'REJECT',
  WITHDRAW = 'WITHDRAW',
  QUERY = 'QUERY',
  RESPONSE = 'RESPONSE',
  HEARTBEAT = 'HEARTBEAT'
}

export interface ResourceRequirement {
  id: string;
  type: string;
  amount: number;
  unit: string;
  constraints?: Record<string, any>;
}

export interface CapabilityRequirement {
  id: string;
  name: string;
  version?: string;
  parameters?: Record<string, any>;
}

export interface NegotiationMessage {
  id: string;
  sessionId: string;
  type: MessageType;
  senderId: string;
  receiverId: string;
  timestamp: number;
  payload: any;
  signature?: string;
}

export interface NegotiationProposal {
  resources: ResourceRequirement[];
  capabilities: CapabilityRequirement[];
  terms: {
    duration: number; // ms
    priority: number; // 0-100
    costLimit?: number;
    deadline?: number;
  };
}

/**
 * NEGOTIATION SESSION
 */

export class NegotiationSession extends EventEmitter {
  public id: string;
  public state: NegotiationState = NegotiationState.INITIALIZED;
  public initiatorId: string;
  public participantId: string;
  public currentProposal: NegotiationProposal | null = null;
  public history: NegotiationMessage[] = [];
  public createdAt: number;
  public updatedAt: number;

  constructor(initiatorId: string, participantId: string) {
    super();
    this.id = uuidv4();
    this.initiatorId = initiatorId;
    this.participantId = participantId;
    this.createdAt = Date.now();
    this.updatedAt = this.createdAt;
  }

  public updateState(newState: NegotiationState) {
    const oldState = this.state;
    this.state = newState;
    this.updatedAt = Date.now();
    this.emit('stateChange', { id: this.id, oldState, newState });
  }

  public addMessage(message: NegotiationMessage) {
    this.history.push(message);
    this.updatedAt = Date.now();
    this.emit('message', message);
  }
}

/**
 * NEGOTIATOR ENGINE
 */

export class CapabilityNegotiator extends EventEmitter {
  private sessions: Map<string, NegotiationSession> = new Map();
  private agentId: string;

  constructor(agentId: string) {
    super();
    this.agentId = agentId;
  }

  /**
   * Start a new negotiation with another agent
   */
  public async initiate(participantId: string, proposal: NegotiationProposal): Promise<NegotiationSession> {
    const session = new NegotiationSession(this.agentId, participantId);
    session.currentProposal = proposal;
    this.sessions.set(session.id, session);
    
    const message: NegotiationMessage = {
      id: uuidv4(),
      sessionId: session.id,
      type: MessageType.PROPOSAL,
      senderId: this.agentId,
      receiverId: participantId,
      timestamp: Date.now(),
      payload: proposal
    };

    session.addMessage(message);
    session.updateState(NegotiationState.PROPOSED);
    
    // In a real system, this would be sent over the wire
    this.emit('outgoingMessage', message);
    
    return session;
  }

  /**
   * Handle an incoming message from another agent
   */
  public async handleMessage(message: NegotiationMessage) {
    let session = this.sessions.get(message.sessionId);

    if (!session) {
      if (message.type === MessageType.PROPOSAL) {
        session = new NegotiationSession(message.senderId, this.agentId);
        session.id = message.sessionId; // Sync session ID
        this.sessions.set(session.id, session);
      } else {
        throw new Error(`Unknown session ID: ${message.sessionId}`);
      }
    }

    session.addMessage(message);

    switch (message.type) {
      case MessageType.PROPOSAL:
        await this.onProposal(session, message.payload);
        break;
      case MessageType.COUNTER_PROPOSAL:
        await this.onCounterProposal(session, message.payload);
        break;
      case MessageType.ACCEPT:
        await this.onAccept(session);
        break;
      case MessageType.REJECT:
        await this.onReject(session);
        break;
      case MessageType.WITHDRAW:
        await this.onWithdraw(session);
        break;
    }
  }

  private async onProposal(session: NegotiationSession, proposal: NegotiationProposal) {
    session.currentProposal = proposal;
    session.updateState(NegotiationState.NEGOTIATING);
    this.emit('proposalReceived', { session, proposal });
  }

  private async onCounterProposal(session: NegotiationSession, proposal: NegotiationProposal) {
    session.currentProposal = proposal;
    session.updateState(NegotiationState.COUNTER_PROPOSED);
    this.emit('counterProposalReceived', { session, proposal });
  }

  private async onAccept(session: NegotiationSession) {
    session.updateState(NegotiationState.ACCEPTED);
    this.emit('negotiationAccepted', session);
  }

  private async onReject(session: NegotiationSession) {
    session.updateState(NegotiationState.REJECTED);
    this.emit('negotiationRejected', session);
  }

  private async onWithdraw(session: NegotiationSession) {
    session.updateState(NegotiationState.WITHDRAWN);
    this.emit('negotiationWithdrawn', session);
  }

  /**
   * Accept the current proposal in a session
   */
  public async accept(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    const message: NegotiationMessage = {
      id: uuidv4(),
      sessionId: session.id,
      type: MessageType.ACCEPT,
      senderId: this.agentId,
      receiverId: session.initiatorId === this.agentId ? session.participantId : session.initiatorId,
      timestamp: Date.now(),
      payload: null
    };

    session.addMessage(message);
    session.updateState(NegotiationState.ACCEPTED);
    this.emit('outgoingMessage', message);
  }

  /**
   * Reject the current proposal in a session
   */
  public async reject(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    const message: NegotiationMessage = {
      id: uuidv4(),
      sessionId: session.id,
      type: MessageType.REJECT,
      senderId: this.agentId,
      receiverId: session.initiatorId === this.agentId ? session.participantId : session.initiatorId,
      timestamp: Date.now(),
      payload: null
    };

    session.addMessage(message);
    session.updateState(NegotiationState.REJECTED);
    this.emit('outgoingMessage', message);
  }
}

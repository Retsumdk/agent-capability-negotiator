import { NegotiationProposal, ResourceRequirement, CapabilityRequirement } from './core';

/**
 * STRATEGY INTERFACES
 */

export interface EvaluationResult {
  decision: 'ACCEPT' | 'REJECT' | 'COUNTER';
  reason?: string;
  counterProposal?: NegotiationProposal;
}

export interface NegotiationPolicy {
  maxDuration: number;
  minPriority: number;
  maxCost?: number;
  requiredCapabilities?: string[];
  restrictedResources?: string[];
}

/**
 * NEGOTIATION STRATEGY
 */

export class NegotiationStrategy {
  private policy: NegotiationPolicy;

  constructor(policy: NegotiationPolicy) {
    this.policy = policy;
  }

  /**
   * Evaluate an incoming proposal against the policy
   */
  public evaluate(proposal: NegotiationProposal): EvaluationResult {
    // 1. Check constraints
    if (proposal.terms.duration > this.policy.maxDuration) {
      return {
        decision: 'COUNTER',
        reason: 'Duration exceeds maximum allowed',
        counterProposal: this.generateCounterProposal(proposal, { duration: this.policy.maxDuration })
      };
    }

    if (proposal.terms.priority < this.policy.minPriority) {
      return {
        decision: 'REJECT',
        reason: 'Priority too low'
      };
    }

    if (this.policy.maxCost && proposal.terms.costLimit && proposal.terms.costLimit > this.policy.maxCost) {
      return {
        decision: 'COUNTER',
        reason: 'Cost exceeds budget',
        counterProposal: this.generateCounterProposal(proposal, { costLimit: this.policy.maxCost })
      };
    }

    // 2. Check capabilities
    if (this.policy.requiredCapabilities) {
      const missing = this.policy.requiredCapabilities.filter(
        req => !proposal.capabilities.some(cap => cap.name === req)
      );
      if (missing.length > 0) {
        return {
          decision: 'REJECT',
          reason: `Missing required capabilities: ${missing.join(', ')}`
        };
      }
    }

    // 3. Check resources
    if (this.policy.restrictedResources) {
      const restricted = proposal.resources.filter(res => this.policy.restrictedResources?.includes(res.type));
      if (restricted.length > 0) {
        return {
          decision: 'REJECT',
          reason: `Proposal contains restricted resources: ${restricted.map(r => r.type).join(', ')}`
        };
      }
    }

    return { decision: 'ACCEPT' };
  }

  /**
   * Helper to generate a counter proposal by modifying specific fields
   */
  private generateCounterProposal(original: NegotiationProposal, overrides: Partial<NegotiationProposal['terms']>): NegotiationProposal {
    return {
      ...original,
      terms: {
        ...original.terms,
        ...overrides
      }
    };
  }
}

/**
 * ADVANCED ADAPTIVE STRATEGY
 */

export class AdaptiveNegotiationStrategy extends NegotiationStrategy {
  private negotiationHistory: Map<string, EvaluationResult[]> = new Map();

  /**
   * Evaluate with learning from previous rounds
   */
  public evaluateAdaptive(sessionId: string, proposal: NegotiationProposal): EvaluationResult {
    const history = this.negotiationHistory.get(sessionId) || [];
    const result = this.evaluate(proposal);
    
    // Logic to detect if we are in a loop or stalemate
    if (history.length > 5) {
      // If we've countered 5 times, maybe we should just reject if it's still not meeting criteria
      if (result.decision === 'COUNTER') {
        return {
          decision: 'REJECT',
          reason: 'Negotiation stalemate reached'
        };
      }
    }

    history.push(result);
    this.negotiationHistory.set(sessionId, history);
    
    return result;
  }
}

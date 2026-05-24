export * from './core';
export * from './strategy';
export * from './registry';

import { CapabilityNegotiator } from './core';
import { AdaptiveNegotiationStrategy } from './strategy';
import { Registry } from './registry';

/**
 * HIGH-LEVEL ORCHESTRATOR
 */

export class AgentNegotiationManager {
  public negotiator: CapabilityNegotiator;
  public strategy: AdaptiveNegotiationStrategy;
  public registry: Registry;
  public agentId: string;

  constructor(agentId: string, policy: any) {
    this.agentId = agentId;
    this.negotiator = new CapabilityNegotiator(agentId);
    this.strategy = new AdaptiveNegotiationStrategy(policy);
    this.registry = new Registry();

    this.setupListeners();
  }

  private setupListeners() {
    this.negotiator.on('proposalReceived', async ({ session, proposal }) => {
      const evaluation = this.strategy.evaluateAdaptive(session.id, proposal);
      
      if (evaluation.decision === 'ACCEPT') {
        await this.negotiator.accept(session.id);
      } else if (evaluation.decision === 'REJECT') {
        await this.negotiator.reject(session.id);
      } else if (evaluation.decision === 'COUNTER' && evaluation.counterProposal) {
        // Handle counter proposal logic
        // This would involve sending a COUNTER_PROPOSAL message
        // For simplicity in this implementation, we'll just reject for now
        // if we can't fully automate the counter-flow
        await this.negotiator.reject(session.id);
      }
    });
  }
}

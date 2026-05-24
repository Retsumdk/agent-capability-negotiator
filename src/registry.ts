import { CapabilityRequirement, ResourceRequirement } from './core';

/**
 * REGISTRY TYPES
 */

export interface CapabilityProvider {
  agentId: string;
  capability: CapabilityRequirement;
  availability: boolean;
  costPerHour: number;
}

export interface ResourceProvider {
  agentId: string;
  resource: ResourceRequirement;
  totalQuantity: number;
  availableQuantity: number;
}

/**
 * CAPABILITY & RESOURCE REGISTRY
 */

export class Registry {
  private capabilities: Map<string, CapabilityProvider[]> = new Map();
  private resources: Map<string, ResourceProvider[]> = new Map();

  /**
   * Register a capability provided by an agent
   */
  public registerCapability(provider: CapabilityProvider) {
    const providers = this.capabilities.get(provider.capability.name) || [];
    providers.push(provider);
    this.capabilities.set(provider.capability.name, providers);
  }

  /**
   * Register a resource provided by an agent
   */
  public registerResource(provider: ResourceProvider) {
    const providers = this.resources.get(provider.resource.type) || [];
    providers.push(provider);
    this.resources.set(provider.resource.type, providers);
  }

  /**
   * Discover agents that can provide a specific capability
   */
  public discoverCapabilities(name: string): CapabilityProvider[] {
    return this.capabilities.get(name) || [];
  }

  /**
   * Discover agents that can provide a specific resource
   */
  public discoverResources(type: string): ResourceProvider[] {
    return this.resources.get(type) || [];
  }

  /**
   * Find the best match for a set of requirements
   */
  public findMatches(requirements: { capabilities: string[], resources: string[] }) {
    const capabilityMatches = requirements.capabilities.map(name => ({
      name,
      providers: this.discoverCapabilities(name).filter(p => p.availability)
    }));

    const resourceMatches = requirements.resources.map(type => ({
      type,
      providers: this.discoverResources(type).filter(p => p.availableQuantity > 0)
    }));

    return {
      capabilityMatches,
      resourceMatches
    };
  }
}

/**
 * AGENT STATUS MONITOR
 */

export class AgentStatusMonitor {
  private activeAgents: Set<string> = new Set();
  private lastSeen: Map<string, number> = new Map();

  public markActive(agentId: string) {
    this.activeAgents.add(agentId);
    this.lastSeen.set(agentId, Date.now());
  }

  public isAlive(agentId: string, timeout: number = 60000): boolean {
    const last = this.lastSeen.get(agentId);
    if (!last) return false;
    return (Date.now() - last) < timeout;
  }

  public prune(timeout: number = 60000) {
    for (const [agentId, last] of this.lastSeen.entries()) {
      if ((Date.now() - last) > timeout) {
        this.activeAgents.delete(agentId);
        this.lastSeen.delete(agentId);
      }
    }
  }
}

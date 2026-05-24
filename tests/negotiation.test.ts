import { expect, test, describe, beforeEach } from "bun:test";
import { CapabilityNegotiator, MessageType, NegotiationState } from "../src/core";
import { NegotiationStrategy } from "../src/strategy";

describe("Agent Capability Negotiation", () => {
  let negotiatorA: CapabilityNegotiator;
  let negotiatorB: CapabilityNegotiator;

  beforeEach(() => {
    negotiatorA = new CapabilityNegotiator("agent-a");
    negotiatorB = new CapabilityNegotiator("agent-b");
  });

  test("should initiate a negotiation session", async () => {
    const proposal = {
      resources: [{ id: "res-1", type: "compute", amount: 10, unit: "core" }],
      capabilities: [{ id: "cap-1", name: "data-processing" }],
      terms: { duration: 3600000, priority: 80 }
    };

    const session = await negotiatorA.initiate("agent-b", proposal);
    
    expect(session.state).toBe(NegotiationState.PROPOSED);
    expect(session.initiatorId).toBe("agent-a");
    expect(session.participantId).toBe("agent-b");
    expect(session.history.length).toBe(1);
    expect(session.history[0].type).toBe(MessageType.PROPOSAL);
  });

  test("should handle proposal acceptance", async () => {
    const proposal = {
      resources: [],
      capabilities: [{ id: "cap-1", name: "test-cap" }],
      terms: { duration: 1000, priority: 50 }
    };

    const sessionA = await negotiatorA.initiate("agent-b", proposal);
    const proposalMsg = sessionA.history[0];

    // Simulate agent-b receiving the message
    await negotiatorB.handleMessage(proposalMsg);
    
    // Agent-b accepts
    await negotiatorB.accept(sessionA.id);

    // Capture the acceptance message
    const acceptMsg = negotiatorB['sessions'].get(sessionA.id)?.history[1];
    expect(acceptMsg?.type).toBe(MessageType.ACCEPT);

    // Simulate agent-a receiving the acceptance
    if (acceptMsg) {
      await negotiatorA.handleMessage(acceptMsg);
    }

    expect(sessionA.state).toBe(NegotiationState.ACCEPTED);
  });

  test("should enforce negotiation strategy policies", () => {
    const policy = {
      maxDuration: 5000,
      minPriority: 70
    };
    const strategy = new NegotiationStrategy(policy);

    const validProposal = {
      resources: [],
      capabilities: [],
      terms: { duration: 4000, priority: 80 }
    };

    const invalidDurationProposal = {
      resources: [],
      capabilities: [],
      terms: { duration: 6000, priority: 80 }
    };

    const invalidPriorityProposal = {
      resources: [],
      capabilities: [],
      terms: { duration: 4000, priority: 60 }
    };

    expect(strategy.evaluate(validProposal).decision).toBe("ACCEPT");
    expect(strategy.evaluate(invalidDurationProposal).decision).toBe("COUNTER");
    expect(strategy.evaluate(invalidPriorityProposal).decision).toBe("REJECT");
  });
});

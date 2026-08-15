import { AIProviderId } from "./types";

export class ProviderCircuitBreaker {
  private state: "CLOSED" | "OPEN" | "HALF_OPEN" = "CLOSED";
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly providerId: AIProviderId;

  constructor(providerId: AIProviderId, failureThreshold = 3, cooldownMs = 60000) {
    this.providerId = providerId;
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
  }

  public canAttempt(): boolean {
    if (this.state === "CLOSED") {
      return true;
    }

    if (this.state === "OPEN") {
      const now = Date.now();
      if (now - this.lastFailureTime > this.cooldownMs) {
        this.state = "HALF_OPEN";
        console.log(`[CircuitBreaker:${this.providerId}] Transitioning OPEN -> HALF_OPEN (Trial attempt).`);
        return true;
      }
      return false;
    }

    // HALF_OPEN allows a trial attempt
    return true;
  }

  public recordSuccess(): void {
    if (this.state !== "CLOSED") {
      console.log(`[CircuitBreaker:${this.providerId}] Request succeeded. Resetting state from ${this.state} to CLOSED.`);
    }
    this.failureCount = 0;
    this.state = "CLOSED";
  }

  public recordFailure(isTransient: boolean): void {
    if (!isTransient) {
      // Do not trip circuit for non-transient errors (e.g. invalid request payload)
      return;
    }

    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold || this.state === "HALF_OPEN") {
      this.state = "OPEN";
      console.warn(`[CircuitBreaker:${this.providerId}] Failures reached ${this.failureCount}. Circuit is now OPEN for ${this.cooldownMs / 1000}s.`);
    }
  }

  public getState(): "CLOSED" | "OPEN" | "HALF_OPEN" {
    if (this.state === "OPEN") {
      const now = Date.now();
      if (now - this.lastFailureTime > this.cooldownMs) {
        return "HALF_OPEN";
      }
    }
    return this.state;
  }

  public reset(): void {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.lastFailureTime = 0;
  }
}

// Backward-compatible export
export class CircuitBreaker extends ProviderCircuitBreaker {
  constructor(failureThreshold = 5, cooldownMs = 60000) {
    super("gemini", failureThreshold, cooldownMs);
  }
  public canAttemptPrimary(): boolean {
    return this.canAttempt();
  }
}

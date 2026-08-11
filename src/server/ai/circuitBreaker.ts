export class CircuitBreaker {
  private state: "CLOSED" | "OPEN" | "HALF_OPEN" = "CLOSED";
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;

  constructor(failureThreshold = 5, cooldownMs = 60000) {
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
  }

  public canAttemptPrimary(): boolean {
    if (this.state === "CLOSED") {
      return true;
    }

    if (this.state === "OPEN") {
      const now = Date.now();
      if (now - this.lastFailureTime > this.cooldownMs) {
        this.state = "HALF_OPEN";
        console.log("[Circuit Breaker] Transitioning from OPEN to HALF_OPEN. Testing primary provider...");
        return true;
      }
      return false;
    }

    // HALF_OPEN allows a trial request
    return true;
  }

  public recordSuccess(): void {
    if (this.state !== "CLOSED") {
      console.log(`[Circuit Breaker] Primary request succeeded. Resetting state from ${this.state} to CLOSED.`);
    }
    this.failureCount = 0;
    this.state = "CLOSED";
  }

  public recordFailure(isTransient: boolean): void {
    if (!isTransient) return; // Do not trip circuit for non-transient errors (e.g. auth, bad payload)

    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold || this.state === "HALF_OPEN") {
      this.state = "OPEN";
      console.warn(`[Circuit Breaker] Failure count reached ${this.failureCount}. Circuit is now OPEN for ${this.cooldownMs / 1000}s.`);
    }
  }

  public getState(): "CLOSED" | "OPEN" | "HALF_OPEN" {
    return this.state;
  }

  public reset(): void {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.lastFailureTime = 0;
  }
}

export const primaryCircuitBreaker = new CircuitBreaker(5, 60000);

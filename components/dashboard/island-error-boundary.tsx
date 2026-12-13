"use client";

import React from "react";
import { RefreshCw } from "lucide-react";

interface IslandErrorBoundaryProps {
  sectionName: string;
  sourceLabel?: string;
  children: React.ReactNode;
}

interface IslandErrorBoundaryState {
  hasError: boolean;
  retryStep: number;
  countdown: number;
}

// Auto-retry backoff schedule from Gallery 9: 20s -> 60s -> 300s -> stop
const RETRY_DELAYS = [20, 60, 300];

export class IslandErrorBoundary extends React.Component<
  IslandErrorBoundaryProps,
  IslandErrorBoundaryState
> {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(props: IslandErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      retryStep: 0,
      countdown: RETRY_DELAYS[0],
    };
  }

  static getDerivedStateFromError(): Partial<IslandErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error(`[farnavi:island-error:${this.props.sectionName}]`, error?.name || "error");
    this.startCountdown(0);
  }

  componentWillUnmount() {
    this.clearTimer();
  }

  private clearTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private startCountdown(step: number) {
    this.clearTimer();
    if (step >= RETRY_DELAYS.length) {
      this.setState({ retryStep: step, countdown: 0 });
      return;
    }
    this.setState({ retryStep: step, countdown: RETRY_DELAYS[step] });
    this.timer = setInterval(() => {
      this.setState((prev) => {
        if (prev.countdown <= 1) {
          this.clearTimer();
          return { hasError: false, retryStep: prev.retryStep + 1, countdown: 0 };
        }
        return { ...prev, countdown: prev.countdown - 1 };
      });
    }, 1000);
  }

  private handleTryNow = () => {
    this.clearTimer();
    this.setState({ hasError: false, retryStep: 0, countdown: RETRY_DELAYS[0] });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { sectionName, sourceLabel = "The service" } = this.props;
    const { retryStep, countdown } = this.state;
    const stopped = retryStep >= RETRY_DELAYS.length;

    const countdownText = stopped
      ? "Automatic retries paused."
      : countdown >= 60
        ? `Trying again in ${Math.ceil(countdown / 60)} min.`
        : `Trying again in ${countdown} s.`;

    return (
      <section aria-label={sectionName} className="app-sec app-isl-err">
        <h2 className="app-sec-title app-serif">{sectionName}</h2>
        <div className="app-isl-err-body">
          <span className="app-isl-err-ic" aria-hidden="true">
            <RefreshCw className="h-4 w-4" strokeWidth={1.7} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="app-isl-err-title">
              Couldn&apos;t load {sectionName.toLowerCase()}.
            </div>
            <div className="app-isl-err-sub">
              {sourceLabel} didn&apos;t answer. {countdownText}
            </div>
          </div>
        </div>
        <div className="app-isl-err-acts">
          <button
            type="button"
            onClick={this.handleTryNow}
            className="app-btn-secondary app-jm-act-sm app-focus"
          >
            Try now
          </button>
        </div>
      </section>
    );
  }
}
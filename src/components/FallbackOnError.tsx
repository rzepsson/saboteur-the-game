import { Component, type ReactNode } from "react";

// Renders `fallback` instead of `children` if they throw, e.g. a 3D scene on a
// device whose WebGL context fails.
export class FallbackOnError extends Component<
  { fallback: ReactNode; children: ReactNode; label: string },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(`${this.props.label} failed, using the fallback`, error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

import { Component, type ErrorInfo, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { EmptyState } from "./PagePrimitives";
import { Button } from "@/components/ui/button";

/**
 * Keeps a rendering error inside the page that threw it. Without this, React
 * unmounts the whole tree and the app goes blank, navigation included, until
 * a full reload. Give it a key that changes with the route so moving to
 * another page starts clean.
 */
export class PageErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page failed to render", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <section className="page-content">
        <EmptyState icon={<TriangleAlert size={22} />} title="This page could not be shown">
          <span>Something in its data was not what the page expected. Other pages still work.</span>
          <details className="error-detail"><summary>Technical detail</summary><code>{error.message}</code></details>
          <span>
            <Button type="button" variant="outline" onClick={() => this.setState({ error: null })}>Try again</Button>{" "}
            <a href="#/cluster">Go to Cluster</a>
          </span>
        </EmptyState>
      </section>
    );
  }
}

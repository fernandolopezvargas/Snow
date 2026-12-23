import { createFileRoute } from "@tanstack/react-router";
import { TradeTools } from "@/components/trade-tools";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <TradeTools />;
}

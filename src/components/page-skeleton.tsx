import { Frame } from "./frame";

const Bar = ({ className }: { className: string }) => <span className={`block animate-pulse rounded-md bg-input/60 ${className}`} />;

export default function PageSkeleton() {
  return (
    <Frame
      title={<Bar className="h-8 w-40" />}
      nav={
        <div aria-hidden="true" className="order-3 flex w-full gap-2 pb-2 md:order-2 md:flex-col md:pb-0">
          <Bar className="h-10 w-24 md:w-full" />
          <Bar className="h-10 w-32 md:w-full" />
        </div>
      }
    >
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Loading</span>
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-xl bg-card p-5 ring-1 ring-foreground/10">
            <Bar className="h-5 w-1/3" />
            <Bar className="h-4 w-full" />
            <Bar className="h-4 w-2/3" />
            <Bar className="h-10 w-32" />
          </div>
        ))}
      </div>
    </Frame>
  );
}

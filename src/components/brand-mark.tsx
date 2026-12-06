import Image from "next/image";
import mark from "../../public/brix4-mark.png";

/** The four-pillars house mark on a white tile, so the navy roof stays visible in dark mode. */
export function BrandMark() {
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white p-0.5 ring-1 ring-[color:var(--border)]">
      <Image src={mark} alt="" className="h-auto w-full" priority />
    </span>
  );
}

import Image from "next/image";

type LogoProps = {
  /** Which background the logo sits on. */
  on?: "ink" | "light";
  className?: string;
};

export function Logo({ on = "ink", className = "h-8 w-auto" }: LogoProps) {
  return (
    <Image
      src={`/brand/lockup-on-${on}.png`}
      alt="HypeCraft Labs"
      width={560}
      height={119}
      priority
      className={className}
    />
  );
}

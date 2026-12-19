import Image from "next/image";

interface LogoProps {
  inverted?: boolean;
  className?: string;
}

export function Logo({ inverted = false, className = "" }: LogoProps) {
  const textColor = inverted ? "text-niebla" : "text-bosque";

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Image
        src="/ruta-cero-logo.png"
        alt=""
        aria-hidden="true"
        width={44}
        height={44}
        priority
      />
      <span className={`font-display text-xl font-bold tracking-tight ${textColor}`}>
        ruta cero<span className={inverted ? "text-lima" : "text-esmeralda"}>.</span>
      </span>
    </span>
  );
}

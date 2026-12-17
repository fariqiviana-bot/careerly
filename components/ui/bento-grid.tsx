import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface BentoGridProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export function BentoGrid({ children, className, ...props }: BentoGridProps) {
  return (
    <div className={cn("fnv-bento-grid", className)} {...props}>
      {children}
    </div>
  );
}

export interface BentoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  eyebrow: string;
  description?: string;
  href: string;
  cta: string;
  accentColor: string;
  bgImage: string;
  Icon?: React.ComponentType<{ className?: string }>;
  customIcon?: React.ReactNode;
  background?: React.ReactNode;
  shortMask?: boolean;
}

export function BentoCard({
  name,
  eyebrow,
  description,
  href,
  cta,
  accentColor,
  bgImage,
  Icon,
  customIcon,
  background,
  shortMask = false,
  className,
  style,
  ...props
}: BentoCardProps) {
  return (
    <div
      style={
        {
          "--fnv-bento-bg": `url('${bgImage}')`,
          "--fnv-bento-c": accentColor,
          ...style,
        } as React.CSSProperties
      }
      className={cn("fnv-bento-card group", shortMask && "is-short", className)}
      {...props}
    >
      {/* Animated preview layer at top, masked smoothly toward bottom copy */}
      <div aria-hidden="true" className="fnv-bento-anim">
        {background}
      </div>

      {/* Bottom text block (slides up 34px on desktop hover; CTA fades up) */}
      <div className="fnv-bento-txt">
        {(Icon || customIcon) && (
          <div className="fnv-bento-ic" aria-hidden="true">
            {customIcon ? customIcon : Icon ? <Icon className="h-[18px] w-[18px]" /> : null}
          </div>
        )}
        <span className="fnv-mono fnv-bento-eyebrow">{eyebrow}</span>
        <h3 className="fnv-bento-h3">{name}</h3>
        {description && <p className="fnv-bento-desc">{description}</p>}
      </div>

      <Link href={href} className="fnv-bento-cta">
        {cta}
      </Link>
    </div>
  );
}
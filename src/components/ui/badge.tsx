import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#26323F] bg-[#1D2630] text-[#F5F7FA]',
        accent: 'border-[#2BABC4]/30 bg-[#2BABC4]/10 text-[#2BABC4]',
        success: 'border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]',
        error: 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]',
        warning: 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]',
        muted: 'border-[#26323F] bg-[#101820] text-[#9AA7B2]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

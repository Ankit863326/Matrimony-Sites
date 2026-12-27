import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/utils";
const variants = cva("inline-flex items-center justify-center gap-2 rounded-full font-semibold transition focus:outline-none focus:ring-2 focus:ring-gold focus:ring-offset-2 focus:ring-offset-ink disabled:opacity-50", { variants: { variant: { gold: "bg-gold text-ink hover:bg-[#f5d58e]", outline: "border border-gold/70 text-gold hover:bg-gold/10", ruby: "bg-ruby text-white hover:bg-[#d43245]", ghost: "text-white hover:text-gold" }, size: { sm: "px-4 py-2 text-sm", md: "px-5 py-3 text-sm" } }, defaultVariants: { variant: "gold", size: "md" } });
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variants> { asChild?: boolean }
export function Button({ className, variant, size, asChild, ...props }: ButtonProps) { const Component = asChild ? Slot : "button"; return <Component className={cn(variants({ variant, size }), className)} {...props} />; }

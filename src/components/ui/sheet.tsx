"use client"

import * as React from "react"
import { XIcon } from "lucide-react"
import { Dialog as SheetPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** Panel que entra desde un borde: a la derecha en computador, desde abajo en celular. */
function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetContent({
  className,
  children,
  side = "right",
  title,
  titleHidden = false,
  overlay = true,
  action,
  ...props
}: Omit<React.ComponentProps<typeof SheetPrimitive.Content>, "title"> & {
  side?: "right" | "bottom"
  title: string
  /** El título siempre existe para lectores de pantalla; así no se ve. */
  titleHidden?: boolean
  /** Sin fondo oscuro la página sigue a la vista y en uso (con `modal={false}` en `Sheet`). */
  overlay?: boolean
  action?: React.ReactNode
}) {
  return (
    <SheetPrimitive.Portal>
      {overlay && (
        <SheetPrimitive.Overlay
          data-slot="sheet-overlay"
          className="shade-motion fixed inset-0 z-50 backdrop-blur-[3px]"
        />
      )}
      <SheetPrimitive.Content
        data-slot="sheet-content"
        aria-describedby={undefined}
        className={cn(
          "bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out fixed z-50 flex flex-col text-sm shadow-float outline-none ease-fluid data-[state=open]:duration-420 data-[state=closed]:duration-220",
          side === "right" &&
            "data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right inset-y-0 right-0 w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:inset-y-3 sm:right-3 sm:w-[400px] sm:overflow-hidden sm:rounded-3xl",
          side === "bottom" &&
            "data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom inset-x-0 bottom-0 max-h-[85dvh] rounded-t-3xl pb-[env(safe-area-inset-bottom)]",
          className
        )}
        {...props}
      >
        <div className={cn("flex shrink-0 items-center gap-2 py-3 pr-3 pl-5", titleHidden && "sr-only")}>
          <SheetPrimitive.Title className="flex-1 text-base font-semibold">{title}</SheetPrimitive.Title>
          {action}
          <SheetPrimitive.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Cerrar" className="max-md:size-11">
              <XIcon />
            </Button>
          </SheetPrimitive.Close>
        </div>
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  )
}

export { Sheet, SheetContent }

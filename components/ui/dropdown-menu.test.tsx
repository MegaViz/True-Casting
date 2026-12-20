import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, forwardRef, useImperativeHandle } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Handle = { startAnimation: () => void; stopAnimation: () => void };

const startAnimation = jest.fn();
const stopAnimation = jest.fn();

const AnimatedIcon = forwardRef<Handle>(function AnimatedIcon(_, ref) {
  useImperativeHandle(ref, () => ({ startAnimation, stopAnimation }));
  return <svg aria-hidden />;
});

describe("DropdownMenuItem", () => {
  it("animates a child icon on hover and still forwards the icon's own ref", () => {
    const ownRef = createRef<Handle>();
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>
            <AnimatedIcon ref={ownRef} />
            Edit
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const item = screen.getByRole("menuitem", { name: "Edit" });
    fireEvent.mouseEnter(item);
    fireEvent.mouseLeave(item);

    expect(startAnimation).toHaveBeenCalledTimes(1);
    expect(stopAnimation).toHaveBeenCalledTimes(1);
    expect(ownRef.current?.startAnimation).toBe(startAnimation);
  });
});

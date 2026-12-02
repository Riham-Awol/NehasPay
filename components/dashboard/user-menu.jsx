"use client";

import { LogIn, LogOut, Settings, User } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initials } from "@/lib/utils";

/** @param {{ user: { name?: string, email?: string } | null }} props */
export function UserMenu({ user }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="focus-visible:outline-ring rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-label="Account menu"
      >
        <Avatar className="size-9">
          <AvatarFallback>
            {user ? initials(user.name) : <User className="size-4" />}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="font-normal">
          {user ? (
            <>
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-muted-foreground truncate text-xs">{user.email}</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium">Not signed in</p>
              <p className="text-muted-foreground text-xs">Preview mode</p>
            </>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {user ? (
          <DropdownMenuItem disabled>
            <LogOut /> Sign out
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem asChild>
            <Link href="/login">
              <LogIn /> Sign in
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

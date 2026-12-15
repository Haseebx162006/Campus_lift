"use client";

import { useState } from "react";
import {
  BadgeCheck,
  Ban,
  CarFront,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { isAdminRole } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { AdminUserItem } from "./types";

interface UsersManagementTableProps {
  users: AdminUserItem[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  busyUserId: number | null;
  currentUserId?: number;
  onToggleBlock: (user: AdminUserItem) => void | Promise<void>;
  onDelete: (userId: number) => void | Promise<void>;
}

export function UsersManagementTable({
  users,
  searchQuery,
  onSearchChange,
  busyUserId,
  currentUserId,
  onToggleBlock,
  onDelete,
}: UsersManagementTableProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredUsers = normalizedQuery
    ? users.filter((u) => {
        const haystack = [u.full_name, u.email, u.role, u.department ?? ""]
          .join(" ")
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : users;

  async function handleConfirmDelete(userId: number) {
    await onDelete(userId);
    setConfirmDeleteId(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5a6a84]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name, email, role, or department..."
            aria-label="Search users"
            className="h-10 w-full rounded-xl border-2 border-[#172a46] bg-white pr-9 pl-10 text-sm text-[#172a46] placeholder:text-[#5a6a84] focus:outline-none focus:ring-2 focus:ring-[#f7e64a]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#5a6a84] hover:text-[#172a46]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="text-xs font-medium text-[#5a6a84]">
          Showing {filteredUsers.length} of {users.length} users
        </p>
      </div>

      {filteredUsers.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#b3cbe2] bg-white p-10 text-center">
          <Users className="mx-auto h-10 w-10 text-[#5a6a84]" aria-hidden="true" />
          <h3 className="font-display mt-3 text-lg font-bold text-[#172a46]">
            No matching users
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#3c5072]">
            {searchQuery
              ? "Try a different name, email, or department query."
              : "Registered campus accounts will appear here."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border-2 border-[#172a46] bg-white shadow-[4px_4px_0_#172a46]">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-[#172a46] bg-[#f2f7fc]">
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    User
                  </th>
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Role
                  </th>
                  <th className="font-display px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Status &amp; Privileges
                  </th>
                  <th className="font-display px-4 py-3 text-right text-xs font-bold uppercase tracking-[0.1em] text-[#3c5072]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d6e8f5]">
                {filteredUsers.map((u) => {
                  const isBusy = busyUserId === u.user_id;
                  const isSelf = currentUserId === u.user_id;
                  const isConfirming = confirmDeleteId === u.user_id;

                  return (
                    <tr
                      key={u.user_id}
                      className={cn(
                        "transition-colors hover:bg-[#f2f7fc]/60",
                        !u.is_active && "bg-[#fce7e9]/20"
                      )}
                    >
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-display font-bold text-[#172a46]">
                          {u.full_name}
                          {isSelf && (
                            <span className="ml-2 rounded-md bg-[#f7e64a] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#172a46]">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#5a6a84]">{u.email}</p>
                        {u.department && (
                          <p className="mt-0.5 text-xs text-[#3c5072]">
                            {u.department}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                            isAdminRole(u.role)
                              ? "border-[#172a46] bg-[#f7e64a] text-[#172a46]"
                              : "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]"
                          )}
                        >
                          {isAdminRole(u.role) && (
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          )}
                          {u.role}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                              u.is_email_verified
                                ? "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]"
                                : "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]"
                            )}
                          >
                            <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                            {u.is_email_verified ? "Verified" : "Unverified"}
                          </span>

                          {u.can_drive && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#2563a8]/30 bg-[#e5effa] px-2.5 py-0.5 text-xs font-bold text-[#2563a8]">
                              <CarFront className="h-3 w-3" aria-hidden="true" />
                              Driver
                            </span>
                          )}

                          {!u.is_active && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#c2343f]/30 bg-[#fce7e9] px-2.5 py-0.5 text-xs font-bold text-[#c2343f]">
                              <Ban className="h-3 w-3" aria-hidden="true" />
                              Blocked
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy || isSelf}
                            onClick={() => onToggleBlock(u)}
                            title={
                              isSelf
                                ? "Cannot block your own account"
                                : u.is_active
                                  ? "Block user"
                                  : "Unblock user"
                            }
                            className={cn(
                              "btn-press inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45",
                              u.is_active
                                ? "border-[#9a5b06]/40 bg-[#fdf1d6] text-[#9a5b06] hover:bg-[#fbe8be]"
                                : "border-[#1d7a46]/40 bg-[#e1f3e8] text-[#1d7a46] hover:bg-[#d2ecdc]"
                            )}
                          >
                            {u.is_active ? (
                              <>
                                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Block</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Unblock</span>
                              </>
                            )}
                          </button>

                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#c2343f]/40 bg-[#fce7e9] px-2 py-1">
                              <span className="text-xs font-bold text-[#c2343f]">
                                Delete?
                              </span>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleConfirmDelete(u.user_id)}
                                className="rounded bg-[#c2343f] px-2 py-0.5 text-xs font-bold text-white hover:bg-[#a82933] disabled:opacity-50"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded px-1.5 py-0.5 text-xs font-bold text-[#3c5072] hover:text-[#172a46]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy || isSelf}
                              onClick={() => setConfirmDeleteId(u.user_id)}
                              title={
                                isSelf
                                  ? "Cannot delete your own account"
                                  : "Delete user"
                              }
                              className="btn-press inline-flex h-8 items-center gap-1 rounded-lg border border-[#c2343f]/40 bg-[#fce7e9] px-3 text-xs font-bold text-[#c2343f] hover:bg-[#f9d7da] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <div className="divide-y divide-[#d6e8f5] md:hidden">
            {filteredUsers.map((u) => {
              const isBusy = busyUserId === u.user_id;
              const isSelf = currentUserId === u.user_id;
              const isConfirming = confirmDeleteId === u.user_id;

              return (
                <div
                  key={u.user_id}
                  className={cn("space-y-3 p-4", !u.is_active && "bg-[#fce7e9]/20")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display truncate font-bold text-[#172a46]">
                        {u.full_name}
                        {isSelf && (
                          <span className="ml-2 rounded-md bg-[#f7e64a] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#172a46]">
                            You
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-[#5a6a84]">{u.email}</p>
                      {u.department && (
                        <p className="mt-0.5 text-xs text-[#3c5072]">
                          {u.department}
                        </p>
                      )}
                    </div>

                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                        isAdminRole(u.role)
                          ? "border-[#172a46] bg-[#f7e64a] text-[#172a46]"
                          : "border-[#b3cbe2] bg-[#f2f7fc] text-[#3c5072]"
                      )}
                    >
                      {u.role}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                        u.is_email_verified
                          ? "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]"
                          : "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]"
                      )}
                    >
                      {u.is_email_verified ? "Verified" : "Unverified"}
                    </span>
                    {u.can_drive && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#2563a8]/30 bg-[#e5effa] px-2.5 py-0.5 text-xs font-bold text-[#2563a8]">
                        Driver
                      </span>
                    )}
                    {!u.is_active && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#c2343f]/30 bg-[#fce7e9] px-2.5 py-0.5 text-xs font-bold text-[#c2343f]">
                        Blocked
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy || isSelf}
                      onClick={() => onToggleBlock(u)}
                      className={cn(
                        "btn-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold disabled:opacity-45",
                        u.is_active
                          ? "border-[#9a5b06]/40 bg-[#fdf1d6] text-[#9a5b06]"
                          : "border-[#1d7a46]/40 bg-[#e1f3e8] text-[#1d7a46]"
                      )}
                    >
                      {u.is_active ? "Block" : "Unblock"}
                    </button>

                    {isConfirming ? (
                      <div className="flex flex-1 items-center justify-end gap-1.5 rounded-lg border border-[#c2343f]/40 bg-[#fce7e9] px-2.5 py-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleConfirmDelete(u.user_id)}
                          className="rounded bg-[#c2343f] px-2.5 py-1 text-xs font-bold text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 text-xs font-bold text-[#3c5072]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || isSelf}
                        onClick={() => setConfirmDeleteId(u.user_id)}
                        className="btn-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#c2343f]/40 bg-[#fce7e9] px-3 text-xs font-bold text-[#c2343f] disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

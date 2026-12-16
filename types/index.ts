// Identity types shared by the frontend. API payload types live in lib/api/types.ts.

/** Roles as stored by the API ("member" for non-staff accounts). */
export type UserRole = "Admin" | "Manager" | "Support" | "Member" | "member";

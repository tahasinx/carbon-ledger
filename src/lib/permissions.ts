export type Role = "manager" | "recorder" | "auditor";
export type User = { id: number; name: string; role: Role };
const RULES = { manage: ["manager"], record: ["manager", "recorder"], read: ["manager", "recorder", "auditor"] } satisfies Record<string, Role[]>;
export type Permission = keyof typeof RULES;
export const can = (user: { role: Role }, p: Permission) => (RULES[p] as Role[]).includes(user.role);
export const HOME: Record<Role, string> = { manager: "/overview", recorder: "/meters", auditor: "/reports" };

// A super admin can also mentor, so "is a mentor" is not the same as the role.
export const isMentor = (user: { role: string; isMentor: boolean }) => user.role === "mentor" || user.isMentor;

export const mentorWhere = { OR: [{ role: "mentor" as const }, { isMentor: true }] };

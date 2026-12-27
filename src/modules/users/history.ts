// A batch a student has left shows the division and roll number they had in it.
type Past = { past: { division: string | null; rollNumber: string | null }[] };

export const pastIn = (cycleId: string) => ({ where: { cycleId }, select: { division: true, rollNumber: true } });
export const asOf = <U extends Past>(user: U) => ({ ...user, ...user.past[0] });
export const membersAsOf = <M extends { user: Past }>(members: M[]) => members.map((m) => ({ ...m, user: asOf(m.user) }));

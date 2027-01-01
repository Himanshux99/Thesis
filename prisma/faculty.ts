import "dotenv/config";
import { db } from "../src/lib/db";
import { createUser } from "../src/modules/auth/create-user";

// The IT faculty and their expertise. Adds what is missing and changes nothing that exists, so it is safe to repeat.
// Run: npx tsx prisma/faculty.ts
const password = process.env.FACULTY_PASSWORD ?? "";
if (password.length < 8) throw new Error("FACULTY_PASSWORD must be at least 8 characters");

const BIG_DATA = "Big Data & Data Science";
const IMAGE = "Image Processing";
const AI = "AI, ML & NLP";
const WEB = "Web App & Mobile App Development";
const SECURITY = "Network Security & Blockchain";
const AR = "Augmented and Virtual Reality";
const IOT = "IoT & Embedded System";

const faculty: [string, string[]][] = [
  ["Dr. Vidya Chitre", [BIG_DATA, IMAGE, AI]],
  ["Dr. Varsha Bhosale", [BIG_DATA, IMAGE]],
  ["Dr. Dilip Motwani", [BIG_DATA, WEB, AI, SECURITY]],
  ["Dr. Sushopti Gawade", [BIG_DATA, WEB, IMAGE, AR, AI]],
  ["Prof. Ajitkumar Khachane", [IOT, IMAGE]],
  ["Dr. Santosh Tamboli", [BIG_DATA, AR, AI]],
  ["Dr. Rugved Deolekar", [BIG_DATA, WEB, AI]],
  ["Dr. Shashikant Mahajan", [WEB, IMAGE, SECURITY]],
  ["Dr. Digambar Puri", [IMAGE, AI]],
  ["Dr. Rasika Ransing", [BIG_DATA, IOT, SECURITY]],
  ["Dr. Neha Kudu", [BIG_DATA, IMAGE, AI, SECURITY]],
  ["Dr. Akshay Loke", [WEB, IMAGE]],
  ["Prof. Debarati Ghosal", [BIG_DATA, WEB, IMAGE, AI]],
  ["Prof. Deepali Shrikhande", [WEB, AI]],
  ["Prof. Bhanu Tekwani", [BIG_DATA, WEB, AR, AI]],
  ["Prof. Kanchan Dhuri", [WEB, IOT, IMAGE, AI]],
  ["Prof. Vinita Bhandiwad", [IOT, IMAGE, SECURITY]],
  ["Prof. Shruti Agarwal", [BIG_DATA, AR, AI]],
  ["Prof. Pallavi Kharat", [BIG_DATA, IMAGE, AI]],
  ["Prof. Dhanashree Tamhane", [BIG_DATA, WEB, AI]],
];

// first.last@vit.edu.in, without the title.
const emailFor = (name: string) => {
  const parts = name.replace(/^(Dr|Prof)\.\s*/, "").toLowerCase().split(/\s+/);
  return `${parts[0]}.${parts.at(-1)}@vit.edu.in`;
};

const { id: departmentId } = await db.department.findUniqueOrThrow({ where: { code: "IT" } });
const cycle = await db.cycle.findFirstOrThrow({ where: { departmentId, active: true } });

const domainIds = new Map<string, string>();
for (const name of [BIG_DATA, IMAGE, AI, WEB, SECURITY, AR, IOT]) {
  const domain = await db.domain.upsert({ where: { cycleId_name: { cycleId: cycle.id, name } }, update: {}, create: { cycleId: cycle.id, name } });
  domainIds.set(name, domain.id);
}

for (const [name, domains] of faculty) {
  const email = emailFor(name);
  let user = await db.user.findUnique({ where: { email }, include: { expertise: { where: { cycleId: cycle.id } } } });
  if (!user) {
    await createUser({ role: "mentor", email, name, password, departmentId });
    user = await db.user.findUniqueOrThrow({ where: { email }, include: { expertise: { where: { cycleId: cycle.id } } } });
    console.log(`created ${email}`);
  }
  if (!user.expertise.length) {
    await db.user.update({ where: { id: user.id }, data: { expertise: { connect: domains.map((d) => ({ id: domainIds.get(d)! })) } } });
  }
  // Students only see published mentors. The list is fixed once allocation starts.
  if (!cycle.allocationStartedAt) {
    await db.cycleMentor.createMany({ data: [{ cycleId: cycle.id, mentorId: user.id }], skipDuplicates: true });
  }
}
await db.$disconnect();

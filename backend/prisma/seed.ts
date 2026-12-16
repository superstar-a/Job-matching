import { PrismaClient, Role, WorkMode, JobSourceType, JobStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const SKILLS_CATALOG: Array<{ name: string; category: string }> = [
  { name: 'TypeScript', category: 'LANGUAGE' },
  { name: 'JavaScript', category: 'LANGUAGE' },
  { name: 'Python', category: 'LANGUAGE' },
  { name: 'Java', category: 'LANGUAGE' },
  { name: 'Go', category: 'LANGUAGE' },
  { name: 'Rust', category: 'LANGUAGE' },
  { name: 'SQL', category: 'LANGUAGE' },
  { name: 'React', category: 'FRAMEWORK' },
  { name: 'Next.js', category: 'FRAMEWORK' },
  { name: 'Vue.js', category: 'FRAMEWORK' },
  { name: 'NestJS', category: 'FRAMEWORK' },
  { name: 'Node.js', category: 'FRAMEWORK' },
  { name: 'Express.js', category: 'FRAMEWORK' },
  { name: 'FastAPI', category: 'FRAMEWORK' },
  { name: 'Django', category: 'FRAMEWORK' },
  { name: 'Spring Boot', category: 'FRAMEWORK' },
  { name: 'Flutter', category: 'FRAMEWORK' },
  { name: 'PostgreSQL', category: 'DATABASE' },
  { name: 'MySQL', category: 'DATABASE' },
  { name: 'MongoDB', category: 'DATABASE' },
  { name: 'Redis', category: 'DATABASE' },
  { name: 'Docker', category: 'TOOL' },
  { name: 'Kubernetes', category: 'TOOL' },
  { name: 'Git', category: 'TOOL' },
  { name: 'GitHub Actions', category: 'TOOL' },
  { name: 'Linux', category: 'TOOL' },
  { name: 'REST API', category: 'CONCEPT' },
  { name: 'GraphQL', category: 'CONCEPT' },
  { name: 'Microservices', category: 'CONCEPT' },
  { name: 'Machine Learning', category: 'AI' },
  { name: 'NLP', category: 'AI' },
  { name: 'Scikit-learn', category: 'AI' },
  { name: 'PyTorch', category: 'AI' },
  { name: 'Tailwind CSS', category: 'FRAMEWORK' },
];

export function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

async function main(): Promise<void> {
  console.log('Seeding Job-Matching v2 PostgreSQL database...');

  // 1. Skills catalog
  const skillMap = new Map<string, number>();
  for (const item of SKILLS_CATALOG) {
    const normalizedName = normalizeSkillName(item.name);
    const skill = await prisma.skill.upsert({
      where: { normalizedName },
      update: { name: item.name, category: item.category },
      create: { name: item.name, normalizedName, category: item.category },
    });
    skillMap.set(normalizedName, skill.id);
  }

  // 2. Demo accounts (password: Password123!)
  const demoPasswordHash = await bcrypt.hash('Password123!', 10);

  await prisma.user.upsert({
    where: { email: 'admin@jobmatching.local' },
    update: {},
    create: {
      email: 'admin@jobmatching.local',
      fullName: 'System Administrator',
      passwordHash: demoPasswordHash,
      role: Role.ADMIN,
    },
  });

  const recruiter = await prisma.user.upsert({
    where: { email: 'hr@techviet.local' },
    update: {},
    create: {
      email: 'hr@techviet.local',
      fullName: 'Nguyễn Minh Anh (HR)',
      passwordHash: demoPasswordHash,
      role: Role.RECRUITER,
    },
  });

  const candidate = await prisma.user.upsert({
    where: { email: 'candidate@student.local' },
    update: {},
    create: {
      email: 'candidate@student.local',
      fullName: 'Trần Hoàng Nam',
      passwordHash: demoPasswordHash,
      role: Role.CANDIDATE,
    },
  });

  await prisma.candidateProfile.upsert({
    where: { userId: candidate.id },
    update: {},
    create: {
      userId: candidate.id,
      headline: 'Full-Stack Software Engineer (React / NestJS / PostgreSQL)',
      yearsExperience: 1,
      location: 'TP. Hồ Chí Minh',
      expectedSalaryMin: 15000000,
      expectedSalaryMax: 25000000,
    },
  });

  // 3. Demo companies
  const techViet = await prisma.company.upsert({
    where: { slug: 'techviet-solutions' },
    update: {},
    create: {
      ownerId: recruiter.id,
      name: 'TechViet Solutions',
      slug: 'techviet-solutions',
      website: 'https://techviet.local',
      location: 'TP. Hồ Chí Minh',
      description: 'Công ty phát triển nền tảng SaaS và hệ thống AI phân tích dữ liệu doanh nghiệp.',
    },
  });

  const cloudBridge = await prisma.company.upsert({
    where: { slug: 'cloudbridge-vn' },
    update: {},
    create: {
      ownerId: recruiter.id,
      name: 'CloudBridge Vietnam',
      slug: 'cloudbridge-vn',
      website: 'https://cloudbridge.local',
      location: 'Hà Nội',
      description: 'Đội ngũ kỹ sư xây dựng kiến trúc Microservices, DevOps và FinTech.',
    },
  });

  // 4. Sample jobs with normalized required & preferred skills
  const sampleJobs = [
    {
      externalId: 'seed-job-1',
      companyId: techViet.id,
      title: 'Backend Engineer (NestJS & PostgreSQL)',
      description:
        'Thiết kế và phát triển REST API hiệu năng cao với NestJS, Prisma, PostgreSQL và Redis Queue.',
      requirements:
        'Thành thạo TypeScript, NestJS, PostgreSQL, Docker. Có kinh nghiệm viết Unit/Integration Test là lợi thế lớn.',
      location: 'TP. Hồ Chí Minh',
      workMode: WorkMode.HYBRID,
      salaryMin: 20000000,
      salaryMax: 35000000,
      minYearsExp: 1,
      requiredSkills: ['TypeScript', 'NestJS', 'PostgreSQL', 'REST API'],
      preferredSkills: ['Redis', 'Docker', 'GitHub Actions'],
    },
    {
      externalId: 'seed-job-2',
      companyId: techViet.id,
      title: 'Frontend Developer (React + TypeScript)',
      description:
        'Xây dựng giao diện web hiện đại, mượt mà bằng React, TypeScript, Tailwind CSS và tích hợp API.',
      requirements:
        'Kinh nghiệm làm việc với React, TypeScript, Tailwind CSS, Git và tư duy UX tốt.',
      location: 'TP. Hồ Chí Minh',
      workMode: WorkMode.REMOTE,
      salaryMin: 16000000,
      salaryMax: 28000000,
      minYearsExp: 1,
      requiredSkills: ['React', 'TypeScript', 'Tailwind CSS', 'Git'],
      preferredSkills: ['Next.js', 'REST API', 'Docker'],
    },
    {
      externalId: 'seed-job-3',
      companyId: techViet.id,
      title: 'AI / NLP Engineer (Python & FastAPI)',
      description:
        'Huấn luyện và triển khai mô hình NLP phân tích CV/JD, tối ưu inference trên CPU và xây dựng API FastAPI.',
      requirements:
        'Thành thạo Python, FastAPI, Machine Learning, Scikit-learn, NLP. Biết Docker và PostgreSQL.',
      location: 'TP. Hồ Chí Minh',
      workMode: WorkMode.HYBRID,
      salaryMin: 25000000,
      salaryMax: 45000000,
      minYearsExp: 2,
      requiredSkills: ['Python', 'FastAPI', 'Machine Learning', 'NLP', 'Scikit-learn'],
      preferredSkills: ['PyTorch', 'Docker', 'PostgreSQL'],
    },
    {
      externalId: 'seed-job-4',
      companyId: cloudBridge.id,
      title: 'Full-Stack JavaScript Engineer (Fresher/Junior)',
      description:
        'Tham gia phát triển trọn vẹn tính năng từ React Frontend đến Node.js/NestJS Backend.',
      requirements:
        'Nắm chắc JavaScript/TypeScript, React, Node.js, SQL/PostgreSQL và Git workflow.',
      location: 'Hà Nội',
      workMode: WorkMode.ONSITE,
      salaryMin: 14000000,
      salaryMax: 24000000,
      minYearsExp: 0,
      requiredSkills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'PostgreSQL'],
      preferredSkills: ['NestJS', 'Docker', 'Redis'],
    },
    {
      externalId: 'seed-job-5',
      companyId: cloudBridge.id,
      title: 'DevOps & Platform Engineer (Docker & CI/CD)',
      description:
        'Thiết kế quy trình CI/CD GitHub Actions, vận hành Docker/Kubernetes, giám sát và bảo mật hệ thống.',
      requirements:
        'Kinh nghiệm Linux, Docker, GitHub Actions, PostgreSQL/Redis vận hành thực tế.',
      location: 'Hà Nội',
      workMode: WorkMode.HYBRID,
      salaryMin: 28000000,
      salaryMax: 48000000,
      minYearsExp: 2,
      requiredSkills: ['Docker', 'Linux', 'GitHub Actions', 'PostgreSQL'],
      preferredSkills: ['Kubernetes', 'Redis', 'Python'],
    },
  ];

  for (const j of sampleJobs) {
    const job = await prisma.job.upsert({
      where: {
        uq_jobs_source_external: {
          sourceName: 'seed',
          externalId: j.externalId,
        },
      },
      update: {},
      create: {
        companyId: j.companyId,
        createdById: recruiter.id,
        title: j.title,
        description: j.description,
        requirements: j.requirements,
        location: j.location,
        workMode: j.workMode,
        salaryMin: j.salaryMin,
        salaryMax: j.salaryMax,
        currency: 'VND',
        minYearsExp: j.minYearsExp,
        sourceType: JobSourceType.MANUAL,
        sourceName: 'seed',
        externalId: j.externalId,
        status: JobStatus.PUBLISHED,
      },
    });

    const attachSkills = async (names: string[], isRequired: boolean): Promise<void> => {
      for (const name of names) {
        const skillId = skillMap.get(normalizeSkillName(name));
        if (!skillId) continue;
        await prisma.jobSkill.upsert({
          where: { jobId_skillId: { jobId: job.id, skillId } },
          update: { isRequired },
          create: { jobId: job.id, skillId, isRequired },
        });
      }
    };

    await attachSkills(j.requiredSkills, true);
    await attachSkills(j.preferredSkills, false);
  }

  console.log('Seed completed: skills, demo users (Password123!), companies, and sample jobs.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

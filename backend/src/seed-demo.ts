/**
 * Sample accounts for trying trainer mode.
 *   DEMO_PASSWORD=choose-one npm run seed:demo      (stop the API first when using the SQLite file)
 */
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hash } from 'bcryptjs';
import { AppModule } from './app.module';
import { User } from './db/entities';
import { PlansService } from './plans/plans.service';
import { ProfileService } from './profile/profile.service';

const PEOPLE = [
  { email: 'trainer@demo.fitcoach', name: 'Demo Trainer', trainer: true, linked: false },
  { email: 'ravi@demo.fitcoach', name: 'Ravi Demo', trainer: false, linked: true },
  { email: 'priya@demo.fitcoach', name: 'Priya Demo', trainer: false, linked: true },
  { email: 'arjun@demo.fitcoach', name: 'Arjun Demo', trainer: false, linked: false },
];

async function main() {
  const password = process.env.DEMO_PASSWORD ?? '';
  if (password.length < 8) throw new Error('Set DEMO_PASSWORD to at least 8 characters');

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const users = app.get<import('typeorm').Repository<User>>(getRepositoryToken(User));
  const profiles = app.get(ProfileService);
  const plans = app.get(PlansService);
  const passwordHash = await hash(password, 10);

  // On an empty database, make an admin so trainer access can be tried too.
  const empty = (await users.count()) === 0;
  const people = empty
    ? [{ email: 'admin@demo.fitcoach', name: 'Demo Admin', trainer: false, linked: false, admin: true }, ...PEOPLE]
    : PEOPLE;

  let trainerId = '';
  for (const p of people) {
    let user = await users.findOneBy({ email: p.email });
    if (user) {
      console.log(`kept     ${p.email} (already there)`);
    } else {
      const admin = 'admin' in p;
      user = await users.save(users.create({ email: p.email, name: p.name, passwordHash, isActive: true, isAdmin: admin, isTrainer: p.trainer }));
      await profiles.update(user.id, {
        age: 28,
        gender: null,
        heightCm: 172,
        weightKg: 70,
        experience: 'beginner',
        goal: 'muscle',
        location: 'gym',
        daysPerWeek: 3,
        sessionMinutes: 45,
        injuries: [],
        equipment: ['dumbbell', 'barbell', 'bench', 'cable', 'machine'],
      } as any);
      await plans.generate(user.id);
      if (p.linked && trainerId) await users.update(user.id, { trainerId });
      console.log(`created  ${p.email}`);
    }
    if (p.trainer) trainerId = user.id;
  }
  await app.close();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

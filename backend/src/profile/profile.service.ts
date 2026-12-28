import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Equipment, Profile, User, UserEquipment, WorkoutSession } from '../db/entities';
import { FONTS, INJURY_AREAS, PALETTES, UpdateProfileDto, UpdateThemeDto } from './profile.dto';

const PALETTE_SET = new Set<string>(PALETTES);
const FONT_SET = new Set<string>(FONTS);

function parseThemeStored(raw: string | null | undefined): {
  mode: 'light' | 'dark';
  palette: string;
  font: string;
} {
  const fallback = { mode: 'light' as const, palette: 'lagoon', font: 'sport' };
  if (!raw) return fallback;
  const t = raw.trim();
  if (t === 'light' || t === 'dark') return { ...fallback, mode: t };
  const [modePart, palette, font] = t.split(':');
  return {
    mode: modePart === 'dark' ? 'dark' : 'light',
    palette: PALETTE_SET.has(palette) ? palette : fallback.palette,
    font: FONT_SET.has(font) ? font : fallback.font,
  };
}

function packTheme(mode: 'light' | 'dark', palette: string, font: string) {
  return `${mode}:${palette}:${font}`;
}

@Injectable()
export class ProfileService {
  constructor(
    private readonly ds: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Profile) private readonly profiles: Repository<Profile>,
    @InjectRepository(UserEquipment) private readonly userEquipment: Repository<UserEquipment>,
  ) {}

  /** Everything the app needs about the signed-in user in one call. */
  async getMe(userId: string) {
    const user = await this.users.findOneByOrFail({ id: userId });
    const profile = await this.profiles.findOneBy({ userId });
    const equipment = await this.userEquipment.findBy({ userId });
    const theme = parseThemeStored(user.theme);
    const trainer = user.trainerId ? await this.users.findOneBy({ id: user.trainerId }) : null;
    return {
      trainer: trainer ? { id: trainer.id, name: trainer.name } : null,
      trainingNow:
        !!trainer && (await this.ds.getRepository(WorkoutSession).existsBy({ userId, status: 'in_progress', trainerRun: true })),
      user: {
        id: user.id,
        isTrainer: !!user.isTrainer,
        email: user.email,
        name: user.name,
        theme: packTheme(theme.mode, theme.palette, theme.font),
        palette: theme.palette,
        font: theme.font,
        isAdmin: !!user.isAdmin,
        isActive: !!user.isActive,
      },
      profile: profile ? this.publicProfile(profile) : null,
      equipment: equipment.map((e) => e.equipmentKey),
    };
  }

  async updateTheme(userId: string, dto: UpdateThemeDto) {
    const current = parseThemeStored((await this.users.findOneByOrFail({ id: userId })).theme);
    let mode = dto.theme;
    let palette = dto.palette ?? current.palette;
    let font = dto.font ?? current.font;
    if (dto.preference) {
      const parsed = parseThemeStored(dto.preference);
      mode = parsed.mode;
      palette = parsed.palette;
      font = parsed.font;
    }
    if (!PALETTE_SET.has(palette)) palette = 'lagoon';
    if (!FONT_SET.has(font)) font = 'sport';
    const stored = packTheme(mode, palette, font);
    await this.users.update({ id: userId }, { theme: stored });
    return { theme: stored, palette, font };
  }

  async update(userId: string, dto: UpdateProfileDto) {
    await this.ds.transaction(async (m) => {
      const profile = (await m.findOneBy(Profile, { userId })) ?? m.create(Profile, { userId });
      profile.age = dto.age ?? null;
      profile.gender = dto.gender ?? null;
      profile.heightCm = dto.heightCm;
      profile.weightKg = dto.weightKg;
      profile.experience = dto.experience;
      profile.goal = dto.goal;
      profile.location = dto.location;
      profile.daysPerWeek = dto.daysPerWeek;
      profile.sessionMinutes = dto.sessionMinutes;
      profile.injuries = dto.injuries.filter((i) => (INJURY_AREAS as readonly string[]).includes(i)).join(',');
      await m.save(profile);

      if (dto.name?.trim()) await m.update(User, { id: userId }, { name: dto.name.trim() });

      const validKeys = new Set((await m.find(Equipment)).map((e) => e.key));
      const keys = [...new Set(dto.equipment)].filter((k) => validKeys.has(k));
      await m.delete(UserEquipment, { userId });
      if (keys.length) await m.insert(UserEquipment, keys.map((equipmentKey) => ({ userId, equipmentKey })));
    });
    return this.getMe(userId);
  }

  private publicProfile(p: Profile) {
    return {
      age: p.age,
      gender: p.gender,
      heightCm: p.heightCm,
      weightKg: p.weightKg,
      experience: p.experience,
      goal: p.goal,
      location: p.location,
      daysPerWeek: p.daysPerWeek,
      sessionMinutes: p.sessionMinutes,
      injuries: p.injuries ? p.injuries.split(',') : [],
    };
  }
}

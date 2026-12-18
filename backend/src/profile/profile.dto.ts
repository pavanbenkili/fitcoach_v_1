import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const GOALS = ['muscle', 'strength', 'cardio', 'fat_loss', 'general'] as const;
export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const LOCATIONS = ['home', 'gym'] as const;
export const INJURY_AREAS = ['knee', 'lower_back', 'shoulder', 'wrist', 'elbow'] as const;
export const THEMES = ['light', 'dark'] as const;
export const PALETTES = ['lagoon', 'blush', 'coral', 'mint', 'ocean', 'ember', 'slate'] as const;
export const FONTS = ['sport', 'soft', 'classic', 'modern'] as const;

export class UpdateThemeDto {
  @IsIn(THEMES)
  theme: 'light' | 'dark';

  @IsOptional()
  @IsIn(PALETTES)
  palette?: (typeof PALETTES)[number];

  @IsOptional()
  @IsIn(FONTS)
  font?: (typeof FONTS)[number];

  /** Optional packed string light:blush:soft — used when clients send full prefs. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  preference?: string;
}

export class UpdateProfileDto {
  @IsOptional() @IsString() @MaxLength(60)
  name?: string;

  @IsOptional() @IsInt() @Min(13) @Max(100)
  age?: number;

  @IsOptional() @IsIn(['male', 'female', 'other'])
  gender?: string;

  @IsNumber() @Min(100, { message: 'Height must be between 100 and 250 cm' }) @Max(250, { message: 'Height must be between 100 and 250 cm' })
  heightCm: number;

  @IsNumber() @Min(30, { message: 'Weight must be between 30 and 300 kg' }) @Max(300, { message: 'Weight must be between 30 and 300 kg' })
  weightKg: number;

  @IsIn(LEVELS)
  experience: string;

  @IsIn(GOALS)
  goal: string;

  @IsIn(LOCATIONS)
  location: string;

  @IsInt() @Min(2) @Max(6)
  daysPerWeek: number;

  @IsInt() @Min(20) @Max(120)
  sessionMinutes: number;

  @IsArray() @ArrayMaxSize(10) @IsString({ each: true })
  injuries: string[];

  @IsArray() @ArrayMaxSize(60) @IsString({ each: true })
  equipment: string[];
}

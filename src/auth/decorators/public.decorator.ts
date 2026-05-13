import { SetMetadata } from '@nestjs/common';

/** Marca un endpoint como público (sin JWT). Usar con moderación. */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

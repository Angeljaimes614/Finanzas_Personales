import { SetMetadata } from '@nestjs/common';
import { FeatureKey } from '../plans.catalog';

export const REQUIRES_FEATURE = 'requiresFeature';
export const RequiresFeature = (key: FeatureKey) => SetMetadata(REQUIRES_FEATURE, key);

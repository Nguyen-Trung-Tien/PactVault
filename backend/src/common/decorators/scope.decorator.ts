import { SetMetadata } from '@nestjs/common';

export type ScopeResourceType = 'PACT_PARTICIPANT_OR_ARBITRATOR' | 'PACT_CREATOR';

export const SCOPE_RESOURCE_KEY = 'pactvault:scope_resource';

export const RequireScope = (resource: ScopeResourceType): MethodDecorator =>
  SetMetadata(SCOPE_RESOURCE_KEY, resource);

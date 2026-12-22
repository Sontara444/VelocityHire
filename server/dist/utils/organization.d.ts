import { JwtPayload } from '../middleware/auth';
/**
 * Resolve a valid organizationId for the authenticated user.
 * When createIfMissing is true (for write operations by a recruiter without an org),
 * creates a workspace Organization and links it to the User record.
 */
export declare function resolveOrgId(jwtUser: JwtPayload, createIfMissing?: boolean): Promise<string | null>;
//# sourceMappingURL=organization.d.ts.map
import { db } from '@/lib/db';

/**
 * Check if a user has completed onboarding intake.
 *
 * A Profile row existing for this userId means the intake flow
 * (steps 1-6) was completed and confirmed. This is set by
 * /api/profile/intake when the user confirms step 6.
 *
 * @param userId - The user's ID
 * @returns true if intake is complete, false otherwise
 */
export async function hasCompletedIntake(userId: string): Promise<boolean> {
  const profile = await db.profile.findUnique({
    where: { userId },
  });

  return profile !== null;
}

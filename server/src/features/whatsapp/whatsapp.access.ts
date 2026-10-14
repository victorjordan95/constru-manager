import { env } from '../../config/env'
import { prisma } from '../../lib/prisma'

// Temporary production pilot. Keep local fixtures available for development.
export async function hasWhatsappAccess(userId: string): Promise<boolean> {
  if (env.NODE_ENV !== 'production') return true
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } })
  return user?.email.toLowerCase() === 'victorjordan95+admin@gmail.com'
}

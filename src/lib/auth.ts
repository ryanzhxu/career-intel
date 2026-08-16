// NextAuth v4 configuration
// NOT FROZEN — T-02 replaces the body of `authOptions` (providers, adapter,
// callbacks, session strategy). Other tasks should not need to touch this file;
// if they do, follow the process in CONTRACT-CHANGES.md.
import type { NextAuthOptions } from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import GoogleProvider from 'next-auth/providers/google';
import EmailProvider from 'next-auth/providers/email';
import nodemailer from 'nodemailer';
import { db } from './db';
import { logAudit } from './audit';

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(db),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    }),
    EmailProvider({
      server: process.env.EMAIL_SERVER || '',
      from: process.env.EMAIL_FROM || '',
      sendVerificationRequest: async ({ identifier, url, provider, theme }) => {
        const transport = nodemailer.createTransport(provider.server);
        await transport.sendMail({
          to: identifier,
          from: provider.from,
          subject: 'Sign in to Career Intelligence Platform',
          html: `
            <p>Click the link below to sign in:</p>
            <a href="${url}">${url}</a>
            <p>This link will expire in 24 hours.</p>
          `,
        });
      },
    }),
  ],
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    async signIn({ user }) {
      // For brand-new users (Google or email), the adapter has not created
      // the real User row yet when this callback fires — user.id may be a
      // pseudo-id (e.g. the email address itself), not a real database id.
      // Tenant creation for new users happens in the `events.createUser`
      // hook below instead, which fires after the adapter creates the real
      // row. Here, only log sign-in for users that already exist.
      if (!user.id) {
        return false;
      }

      const existingUser = await db.user.findUnique({
        where: { id: user.id },
        select: { tenantId: true },
      });

      if (existingUser?.tenantId) {
        await logAudit({
          tenantId: existingUser.tenantId,
          userId: user.id,
          action: 'user_sign_in',
          metadata: { isNewUser: false },
        });
      }

      return true;
    },

    async session({ session, token }) {
      // Extend the session with user id and tenantId
      if (session.user && token.sub) {
        const user = await db.user.findUnique({
          where: { id: token.sub },
          select: { id: true, tenantId: true },
        });

        if (user) {
          session.user.id = user.id;
          session.user.tenantId = user.tenantId;
        }
      }

      return session;
    },
  },
  events: {
    async createUser({ user }) {
      const tenant = await db.tenant.create({
        data: { name: user.email || 'Personal' },
      });

      await db.user.update({
        where: { id: user.id },
        data: { tenantId: tenant.id },
      });

      await logAudit({
        tenantId: tenant.id,
        userId: user.id,
        action: 'user_sign_in',
        metadata: { isNewUser: true },
      });
    },
  },
  pages: {
    signIn: '/signin',
    signOut: '/signout',
    // Without this, NextAuth sends OAuth/email sign-in failures to its own
    // unstyled default error page instead of back to our /signin page, so
    // the error-message handling there never runs.
    error: '/signin',
  },
};

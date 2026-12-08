// Supabase Edge Function: admin-users
// Foydalanuvchi yaratish / rol berish / bloklash / parol tiklash.
// service_role kaliti FAQAT shu yerda (serverda) ishlatiladi — brauzerga hech qachon chiqmaydi.
//
// O'rnatish:  supabase functions deploy admin-users
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Role = 'super_admin' | 'admin' | 'employee';
const ROLES: Role[] = ['super_admin', 'admin', 'employee'];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
const fail = (message: string, status = 400) => json({ error: message }, status);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('Faqat POST', 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authHeader = req.headers.get('Authorization') ?? '';

  // 1) Chaqiruvchini aniqlash
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return fail('Avtorizatsiya talab qilinadi', 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: caller } = await admin.from('profiles').select('id, role, is_active').eq('id', userData.user.id).single();
  if (!caller || !caller.is_active || !['admin', 'super_admin'].includes(caller.role)) {
    return fail("Bu amal uchun ruxsat yo'q", 403);
  }
  const isSuper = caller.role === 'super_admin';

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("So'rov formati noto'g'ri");
  }

  const targetRole = async (userId: string): Promise<Role | null> => {
    const { data } = await admin.from('profiles').select('role').eq('id', userId).single();
    return (data?.role as Role) ?? null;
  };
  // Admin faqat xodim hisoblarini boshqaradi; admin/super admin hisoblarini — faqat super admin
  const canManage = async (userId: string) => isSuper || (await targetRole(userId)) === 'employee';

  try {
    switch (body.action) {
      case 'create_user': {
        const email = String(body.email ?? '').trim().toLowerCase();
        const password = String(body.password ?? '');
        const fullName = String(body.full_name ?? '').trim();
        const role = (body.role as Role) ?? 'employee';
        const employeeId = body.employee_id ? String(body.employee_id) : null;

        if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Email noto'g'ri");
        if (password.length < 8) return fail("Parol kamida 8 ta belgidan iborat bo'lsin");
        if (fullName.length < 3) return fail('Ismni kiriting');
        if (!ROLES.includes(role)) return fail("Noto'g'ri rol");
        if (role !== 'employee' && !isSuper) return fail('Admin yaratish faqat super adminga ruxsat etilgan', 403);

        if (employeeId) {
          const { data: emp } = await admin.from('employees').select('id, profile_id').eq('id', employeeId).single();
          if (!emp) return fail('Xodim topilmadi', 404);
          if (emp.profile_id) return fail('Bu xodimning hisobi allaqachon mavjud');
        }

        const { data: created, error } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
        if (error || !created.user) {
          const msg = /already|registered|exists/i.test(error?.message ?? '') ? 'Bu email bilan hisob allaqachon mavjud' : error?.message ?? 'Xatolik';
          return fail(msg);
        }
        const uid = created.user.id;
        await admin.from('profiles').update({ full_name: fullName, role }).eq('id', uid);
        if (employeeId) {
          await admin.from('employees').update({ profile_id: uid, email }).eq('id', employeeId);
        }
        return json({ user_id: uid });
      }

      case 'set_role': {
        if (!isSuper) return fail('Rolni faqat super admin o\'zgartiradi', 403);
        const userId = String(body.user_id ?? '');
        const role = body.role as Role;
        if (!ROLES.includes(role)) return fail("Noto'g'ri rol");
        if (userId === caller.id) return fail("O'z rolingizni o'zgartira olmaysiz");
        const { error } = await admin.from('profiles').update({ role }).eq('id', userId);
        if (error) return fail(error.message);
        return json({ ok: true });
      }

      case 'set_active': {
        const userId = String(body.user_id ?? '');
        const active = Boolean(body.active);
        if (userId === caller.id) return fail("O'zingizni bloklay olmaysiz");
        if (!(await canManage(userId))) return fail("Bu foydalanuvchini boshqarishga ruxsat yo'q", 403);
        const { error: banErr } = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? 'none' : '876000h' });
        if (banErr) return fail(banErr.message);
        await admin.from('profiles').update({ is_active: active }).eq('id', userId);
        return json({ ok: true });
      }

      case 'reset_password': {
        const userId = String(body.user_id ?? '');
        const password = String(body.password ?? '');
        if (password.length < 8) return fail("Parol kamida 8 ta belgidan iborat bo'lsin");
        if (userId !== caller.id && !(await canManage(userId))) return fail("Bu foydalanuvchini boshqarishga ruxsat yo'q", 403);
        const { error } = await admin.auth.admin.updateUserById(userId, { password });
        if (error) return fail(error.message);
        return json({ ok: true });
      }

      default:
        return fail("Noma'lum amal");
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Server xatosi', 500);
  }
});

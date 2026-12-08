# Navoiyliklar — ish va oylik nazorati

Axborot agentligi jamoasi uchun haftalik video, Instagram reels va oblojka topshiriqlarini berish, xodim bajargan ishni direktor tasdiqlashi hamda kunlik va oylik daromadni ko‘rish tizimi.

## Ishlash tartibi

1. Direktor **Ish turlari va haqi** sozlamasida, masalan, “Video montaj”, “Instagram reels”, “Oblojka” turlarini va bitta ish uchun haqni kiritadi.
2. **Haftalik topshiriq** yaratib, xodimni tanlaydi. Nomiga hafta va ishni yozadi (masalan, “1-hafta — reels montaj”), soniga 2 yoki 3 deb kiritadi, muddat belgilaydi.
3. Xodim topshiriqni boshlaydi va tugatgach tizimda topshiradi.
4. Direktor topshirilgan ishni tekshirib, tasdiqlaydi. Daromad shundan keyin hisobga qo‘shiladi.
5. Bosh sahifa va kunlik daromad bo‘limlarida bugungi, oylik hamda xodimlar kesimidagi hisob ko‘rinadi.

## Supabase bazasi

`supabase/migrations/` ichidagi SQL fayllarni Supabase **SQL Editor**da quyidagi tartibda bittadan bajaring:

1. `20261124000001_schema.sql`
2. `20261124000002_functions_triggers.sql`
3. `20261124000003_views_reports.sql`
4. `20261124000004_rls_security.sql`
5. `20261124000005_storage_realtime.sql`

Har bir so‘rovdan keyin `Success` chiqqanini kutib, keyingisiga o‘ting.

## Direktor loginini yaratish

Supabase **Authentication → Users → Add user** orqali email va parol bilan hisob yarating. Keyin **SQL Editor**da email va ismni o‘zingiznikiga almashtirib bajaring:

```sql
update public.profiles
set role = 'super_admin', full_name = 'Ism Familiyangiz'
where lower(email) = lower('emailingiz@example.com');
```

Tizimga o‘sha email va parol bilan kiring. Xodimlarning loginlarini xodim kartasidan yaratish uchun `admin-users` Edge Function’ni Supabase CLI orqali joylash kerak:

```bash
npx supabase login
npx supabase link --project-ref ciqwmtbgpzdmxnstrzdv
npx supabase functions deploy admin-users
```

## Ishga tushirish

Loyiha papkasida terminal oching va:

```bash
npm install
npm run dev
```

Sayt terminal ko‘rsatgan manzilda ochiladi. Ishlab chiqarish buildi uchun `npm run build` buyrug‘ini ishlating.

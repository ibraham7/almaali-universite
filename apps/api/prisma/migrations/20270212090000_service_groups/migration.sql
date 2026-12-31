-- تصنيف الخدمات الطلابية في أربع مجموعات، وترتيبها داخل المجموعة. لا يغيّر الخدمة نفسها ولا الطلبات.
CREATE TYPE "ServiceGroup" AS ENUM ('PLEDGES', 'ENROLLMENT', 'DATA_CONTACT', 'ACADEMIC_DOCS');
ALTER TABLE "AffairsService" ADD COLUMN "group" "ServiceGroup", ADD COLUMN "position" INTEGER NOT NULL DEFAULT 1000;

-- الخدمات الموجودة تُصنّف من أسمائها (بلا تشكيل ولا همزات)، وما لا يطابق يبقى بلا مجموعة ليختارها الموظف من «تعديل».
WITH rules(pos, grp, pattern) AS (VALUES
  (13, 'PLEDGES', 'تعهد.*(قسط|اقساط|تسديد)'), (10, 'PLEDGES', 'تعهد'), (11, 'PLEDGES', 'حياه جامعيه'), (12, 'PLEDGES', 'براءه ذمه|براءه الذمه'),
  (20, 'ENROLLMENT', 'ايقاف (ال)?قيد|تاجيل'), (21, 'ENROLLMENT', 'ترقين'), (22, 'ENROLLMENT', 'تغيير (ال)?قيد'),
  (23, 'ENROLLMENT', 'تفعيل (ال)?قيد.*استثنائي'), (24, 'ENROLLMENT', 'تفعيل (ال)?قيد'), (25, 'ENROLLMENT', 'انتقال'), (26, 'ENROLLMENT', 'انسحاب'), (27, 'ENROLLMENT', 'اكمال التسجيل'),
  (30, 'DATA_CONTACT', '(تحديث|تعديل) (ال)?بيانات'), (31, 'DATA_CONTACT', 'شكوي'), (32, 'DATA_CONTACT', 'توكيل'), (33, 'DATA_CONTACT', '(^| )خطي( |$)'), (34, 'DATA_CONTACT', '^(طلب )?عام$'),
  (40, 'ACADEMIC_DOCS', 'اشعار (ال)?تخرج'), (41, 'ACADEMIC_DOCS', 'بيان (ال)?وضع'), (42, 'ACADEMIC_DOCS', 'وثيقه رسميه'), (43, 'ACADEMIC_DOCS', 'كشف (ال)?درجات'), (44, 'ACADEMIC_DOCS', 'كشف (ال)?علامات'), (45, 'ACADEMIC_DOCS', 'وثيقه (ال)?قيد')
), names AS (
  SELECT "id", trim(regexp_replace(translate(regexp_replace("nameAr", '[ًٌٍَُِّْـ]', '', 'g'), 'أإآىة', 'ااايه'), '\s+', ' ', 'g')) AS name FROM "AffairsService"
), found AS (
  SELECT DISTINCT ON (n."id") n."id", r.pos, r.grp FROM names n JOIN rules r ON n.name ~ r.pattern ORDER BY n."id", (r.pos <> 13), (r.pos <> 23), r.pos
)
UPDATE "AffairsService" s SET "group" = f.grp::"ServiceGroup", "position" = f.pos FROM found f WHERE f."id" = s."id";

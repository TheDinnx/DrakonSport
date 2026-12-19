import { execFileSync } from 'node:child_process';

interface Rule {
  test: RegExp;
  subject: string;
  ar: string;
}

const RULES: Rule[] = [
  {
    test: /^(src\/pages\/ScoresPage|src\/components\/MatchRow|src\/styles\/scores|src\/pages\/WatchPage|src\/styles\/content)/,
    subject: 'feat(scores): collapsible date bar, larger match cards, league crests and a live pulse',
    ar: 'شريط تاريخ قابل للطي وبطاقات مباريات أكبر مع شعارات الدوريات ونبض للمباريات المباشرة',
  },
  {
    test: /^(src\/styles\/responsive|src\/styles\/layout)/,
    subject: 'fix(layout): keep the header below the phone notch and shrink the sign in button',
    ar: 'إبقاء الشريط العلوي تحت النوتش وتصغير زر الدخول',
  },
  {
    test: /^(CHANGELOG\.md|src\/data\/changelog)/,
    subject: 'docs(changelog): rewrite the latest notes',
    ar: 'إعادة كتابة آخر ملاحظات التحديث',
  },
  {
    test: /^README\.md$/,
    subject: 'docs(readme): clearer introduction and command list',
    ar: 'مقدمة أوضح وقائمة أوامر',
  },
  {
    test: /^(src\/scripts\/|scripts\/(go|ship|release|check|secrets|setup|doctor)\.ts|scripts\/lib\/|\.gitignore|PRIVATE-NOTES)/,
    subject: 'refactor(scripts): move the tooling into scripts, add key setup and a doctor, never rewrite history',
    ar: 'نقل الأدوات إلى مجلد scripts مع إعداد المفاتيح وفاحص الحالة وبدون إعادة كتابة السجل',
  },
  {
    test: /^functions\/(api\/_middleware|admin\/_middleware|core\/boot)/,
    subject: 'fix(server): create tables and the session secret on first request',
    ar: 'إنشاء الجداول وسر الجلسات تلقائياً عند أول طلب',
  },
  {
    test: /^(functions\/core\/oauth|functions\/api\/auth\/(github|google)\/|functions\/core\/env)/,
    subject: 'feat(auth): sign in and sign up with GitHub and Google',
    ar: 'تسجيل الدخول والتسجيل عبر GitHub وGoogle',
  },
  {
    test: /^(functions\/core\/mail|functions\/api\/auth\/\[\[path\]\]|functions\/core\/user-session)/,
    subject: 'fix(mail): keep sign up working when the email service fails',
    ar: 'استمرار التسجيل حتى عند تعطل خدمة البريد',
  },
  {
    test: /^(functions\/api\/admin|src\/components\/AdminUsers|src\/pages\/AdminPage|functions\/api\/\[\[path\]\])/,
    subject: 'feat(admin): users list with sign up method, counts and removal',
    ar: 'قائمة المستخدمين مع طريقة التسجيل والإحصائيات والحذف',
  },
  {
    test: /^(src\/components\/Effects|src\/lib\/season)/,
    subject: 'feat(effects): seasonal snow, rain, confetti, leaves and fireflies',
    ar: 'مؤثرات موسمية: ثلج ومطر وقصاصات وأوراق ويراعات',
  },
  {
    test: /^(src\/components\/Backdrop|src\/styles\/motion|src\/lib\/themes|src\/app\/App|src\/pages\/SettingsPage|src\/lib\/storage|src\/i18n|src\/styles\/index|src\/styles\/themes)/,
    subject: 'feat(motion): page transitions, animated backgrounds and new themes',
    ar: 'انتقالات بين الصفحات وخلفيات متحركة وثيمات جديدة',
  },
  {
    test: /^(src\/pages\/AccountPage|src\/components\/Icon|src\/lib\/auth|src\/styles\/account)/,
    subject: 'feat(account): GitHub and Google buttons on the sign in page',
    ar: 'أزرار GitHub وGoogle في صفحة الدخول',
  },
  {
    test: /^schema\.sql$/,
    subject: 'feat(db): track the sign up method and the last sign in',
    ar: 'تتبع طريقة التسجيل وآخر دخول',
  },
  {
    test: /^(wrangler\.toml|scripts\/(bind-database|init-local|preflight)|package\.json|bun\.lock)/,
    subject: 'fix(deploy): build without a database variable and publish as dsp',
    ar: 'بناء بدون متغير قاعدة البيانات والنشر باسم dsp',
  },
];

const FALLBACK: Rule = {
  test: /.*/,
  subject: 'chore(sync): update project files',
  ar: 'تحديث ملفات المشروع',
};

const git = (root: string, params: string[]): string =>
  execFileSync('git', params, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

export function commitInGroups(root: string): number {
  const changed = git(root, ['status', '--porcelain', '-uall'])
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''));
  if (!changed.length) return 0;
  const groups = new Map<Rule, string[]>();
  for (const file of changed) {
    const rule = RULES.find((item) => item.test.test(file)) || FALLBACK;
    groups.set(rule, [...(groups.get(rule) || []), file]);
  }
  let made = 0;
  for (const [rule, files] of groups) {
    git(root, ['add', '-A', '--', ...files]);
    if (!git(root, ['diff', '--cached', '--name-only']).trim()) continue;
    git(root, ['commit', '-m', rule.subject, '-m', `ar: ${rule.ar}`]);
    console.log(`✔ ${rule.subject}`);
    made += 1;
  }
  return made;
}

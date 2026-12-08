#!/usr/bin/env python3
"""Search-engine tags for every page (Arabic and English).

Writes, between <!-- seo --> and <!-- /seo --> in each page's <head>: title, description, keywords, robots,
canonical, hreflang (ar / en / x-default), Open Graph, Twitter card and JSON-LD (business, services, breadcrumbs, FAQ).
Also writes public/sitemap.xml.

Run after changing a page:  python3 tools/seo.py   (tools/build-en.py runs it too)
Copy rules (Ali): visible copy says "مناسبة" (any occasion), never wedding/party words (the hidden keywords may say أعراس / wedding, Ali 8 Dec); neutral address; never show the per-cover price.
"""
import html, json, os, re, sys
from datetime import date

SITE = 'https://events.cavaraty.com'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
OG_IMAGE = SITE + '/assets/img/og-cover.jpg'  # 1200x630
PHONE = '+96560003469'
INSTAGRAM = 'https://www.instagram.com/cavaratyevents/'
WHATSAPP = 'https://wa.me/96560003469'
NAME_AR, NAME_EN = 'كفراتي إيفنتس', 'Cavaraty Events'

KW_AR = ('تغطية كاميرات الهواتف, تغطية كاميرا الجوال, ستيكر كاميرا الموبايل, ملصقات تغطية الكاميرا, منع التصوير في المناسبات, '
         'خصوصية المناسبات, تغطية الكاميرات في المناسبات, تغطية كاميرات الجوال في الأعراس, ستيكر الكاميرا للأعراس, منع التصوير في الأعراس, دعوات أعراس إلكترونية, دعوات إلكترونية, دعوات واتساب, تأكيد الحضور, بطاقة دخول QR, '
         'كفراتي إيفنتس, الكويت')
KW_EN = ('phone camera covering, camera sticker, no photography event, event privacy Kuwait, phone camera cover stickers, '
         'wedding phone camera covering Kuwait, wedding camera stickers, wedding e-invitations Kuwait, e-invitations Kuwait, WhatsApp invitations, RSVP, QR entry pass, Cavaraty Events, Kuwait')

# page -> (title, description) per language. Pages not listed keep their own title and get noindex.
PAGES = {
    'index': {
        'ar': ('كفراتي إيفنتس · تغطية كاميرات الهواتف والدعوات الإلكترونية في الكويت',
               'تغطية كاميرات هواتف الضيوف الأمامية والخلفية عند الدخول لحماية خصوصية مناسبتك، ودعوات إلكترونية بالواتساب مع تأكيد الحضور وبطاقة دخول QR. احجز أونلاين في الكويت.'),
        'en': ('Cavaraty Events · Phone camera covering & e-invitations in Kuwait',
               'We cover your guests’ front and back phone cameras at the door to keep your occasion private, and send WhatsApp e-invitations with RSVP and a QR entry pass. Book online in Kuwait.'),
    },
    'covering': {
        'ar': ('تغطية كاميرات الهواتف في المناسبات · كفراتي إيفنتس الكويت',
               'نغطي الكاميرا الأمامية والخلفية لهواتف ضيوفك بملصقات عند الدخول، وفريقنا يرافق مناسبتك إلى النهاية. واتساب والاتصالات تشتغل عادي. خدمة في كل الكويت.'),
        'en': ('Phone camera covering for occasions in Kuwait · Cavaraty Events',
               'We cover your guests’ front and back phone cameras with stickers at the door, and our team stays until the end. WhatsApp and calls keep working. Across Kuwait.'),
    },
    'e-invitations': {
        'ar': ('الدعوات الإلكترونية بالواتساب وتأكيد الحضور · كفراتي إيفنتس',
               'نرسل دعوة مناسبتك لضيوفك بالواتساب من رقمنا الرسمي، مع تأكيد الحضور بضغطة والتذكيرات وبطاقة دخول QR. تبدأ من 45 د.ك.'),
        'en': ('WhatsApp e-invitations with RSVP & QR entry · Cavaraty Events',
               'We send your invitation to your guests on WhatsApp from our official number, with one-tap RSVP, reminders and a QR entry pass. From 45 KD.'),
    },
    'on-time': {
        'ar': ('على الموعد · تذكير بالمواعيد وتأكيدها بالواتساب مجاناً · كفراتي إيفنتس',
               'نظّم مواعيدك مجاناً: تذكيرات لك بالواتساب، ومواعيد مع الناس يقبلونها أو يعتذرون بضغطة، وملخص كل صبح وصورة أسبوعك. لحسابك الشخصي أو لشركتك بشعارك.'),
        'en': ('On Time · Free WhatsApp appointment reminders & confirmations · Cavaraty Events',
               'Organise your appointments for free: WhatsApp reminders for you, appointments people accept or decline in one tap, a morning brief and a picture of your week. Personal or company account with your logo.'),
    },
    'pricing': {
        'ar': ('الأسعار · تغطية كاميرات الهواتف والدعوات الإلكترونية · كفراتي إيفنتس',
               'أسعار تغطية كاميرات الهواتف حسب عدد الضيوف مع تأمين 100 د.ك يرجع بعد المناسبة، وباقات الدعوات الإلكترونية بالواتساب.'),
        'en': ('Pricing · Phone camera covering & e-invitations · Cavaraty Events',
               'Phone camera covering prices by guest count with a 100 KD refundable deposit, and WhatsApp e-invitation packages.'),
    },
    'faq': {
        'ar': ('الأسئلة الشائعة عن تغطية كاميرات الهواتف · كفراتي إيفنتس',
               'كل ما تحتاج تعرفه عن الحجز والدفع والتأمين ويوم المناسبة في خدمة تغطية كاميرات الهواتف والدعوات الإلكترونية.'),
        'en': ('FAQ · Phone camera covering · Cavaraty Events',
               'Everything about booking, payment, the deposit and the day of your occasion for phone camera covering and e-invitations.'),
    },
    'contact': {
        'ar': ('تواصل معنا · كفراتي إيفنتس الكويت',
               'تواصل مع كفراتي إيفنتس بالواتساب أو الإنستغرام للحجز والاستفسار عن تغطية كاميرات الهواتف والدعوات الإلكترونية في الكويت.'),
        'en': ('Contact us · Cavaraty Events Kuwait',
               'Reach Cavaraty Events on WhatsApp or Instagram to book or ask about phone camera covering and e-invitations in Kuwait.'),
    },
    'book': {
        'ar': ('احجز موعدك أونلاين · كفراتي إيفنتس',
               'اختر تاريخ مناسبتك وعدد الضيوف واحجز تغطية كاميرات الهواتف أو الدعوات الإلكترونية أونلاين.'),
        'en': ('Book your date online · Cavaraty Events',
               'Choose your date and guest count and book phone camera covering or e-invitations online.'),
    },
    'terms': {
        'ar': ('الشروط والأحكام · كفراتي إيفنتس', 'شروط وأحكام خدمات كفراتي إيفنتس: تغطية كاميرات الهواتف والدعوات الإلكترونية.'),
        'en': ('Terms & conditions · Cavaraty Events', 'Cavaraty Events terms and conditions for phone camera covering and e-invitations.'),
    },
}
CRUMB = {'ar': 'الرئيسية', 'en': 'Home'}
SHORT = {  # breadcrumb names
    'covering': ('تغطية كاميرات الهواتف', 'Phone camera covering'), 'e-invitations': ('الدعوات الإلكترونية', 'E-invitations'), 'on-time': ('على الموعد', 'On Time'),
    'pricing': ('الأسعار', 'Pricing'), 'faq': ('الأسئلة الشائعة', 'FAQ'), 'contact': ('تواصل معنا', 'Contact us'),
    'book': ('احجز', 'Book'), 'terms': ('الشروط والأحكام', 'Terms & conditions'),
}
PRIORITY = {'index': '1.0', 'covering': '0.9', 'e-invitations': '0.9', 'on-time': '0.9', 'pricing': '0.8', 'book': '0.8', 'faq': '0.7', 'contact': '0.6', 'terms': '0.3'}

BLOCK = re.compile(r'\n?<!-- seo -->.*?<!-- /seo -->', re.S)
OLD = re.compile(r'\n?<(?:title>[^<]*</title|meta (?:name|property)="(?:description|keywords|robots|og:[^"]+|twitter:[^"]+)"[^>]*)>')


def url(page, lang):
    p = '' if page == 'index' else page
    return SITE + ('/en/' if lang == 'en' else '/') + p


def business(lang):
    ar = lang == 'ar'
    return {
        '@type': 'LocalBusiness', '@id': SITE + '/#business',
        'name': NAME_AR if ar else NAME_EN, 'alternateName': NAME_EN if ar else NAME_AR,
        'description': PAGES['index'][lang][1],
        'url': SITE + ('/' if ar else '/en/'), 'logo': SITE + '/assets/img/logo-horizontal-dark.png', 'image': OG_IMAGE,
        'telephone': PHONE, 'address': {'@type': 'PostalAddress', 'addressCountry': 'KW'},
        'areaServed': {'@type': 'Country', 'name': 'Kuwait'}, 'sameAs': [INSTAGRAM, WHATSAPP],
        'contactPoint': {'@type': 'ContactPoint', 'telephone': PHONE, 'contactType': 'customer service',
                         'areaServed': 'KW', 'availableLanguage': ['Arabic', 'English']},
    }


def service(page, lang):
    ar = lang == 'ar'
    s = {'@type': 'Service', 'name': SHORT[page][0 if ar else 1], 'description': PAGES[page][lang][1], 'url': url(page, lang),
         'serviceType': 'Phone camera covering' if page == 'covering' else 'Appointment reminders' if page == 'on-time' else 'Electronic invitations',
         'provider': {'@id': SITE + '/#business'}, 'areaServed': {'@type': 'Country', 'name': 'Kuwait'}}
    if page == 'on-time':  # free at launch (Ali, 8 Dec 2026)
        s['offers'] = {'@type': 'Offer', 'priceCurrency': 'KWD', 'price': '0', 'url': url('on-time', lang)}
    if page == 'e-invitations':  # the starting package price is already on the page; covering prices stay off
        s['offers'] = {'@type': 'Offer', 'priceCurrency': 'KWD', 'price': '45', 'url': url('book', lang) + '?service=invites'}
    return s


def faq(doc):
    qa = re.findall(r'<summary>(.*?)<span class="ic">.*?</summary>\s*<p>(.*?)</p>', doc, re.S)
    clean = lambda t: html.unescape(re.sub(r'<[^>]+>', '', t)).strip()
    return {'@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': clean(q), 'acceptedAnswer': {'@type': 'Answer', 'text': clean(a)}} for q, a in qa]}


def block(page, lang, doc):
    e = lambda t: html.escape(t, quote=True)
    if page not in PAGES:
        return '<meta name="robots" content="noindex, nofollow">'
    title, desc = PAGES[page][lang]
    other = 'en' if lang == 'ar' else 'ar'
    out = [
        f'<title>{e(title)}</title>',
        f'<meta name="description" content="{e(desc)}">',
        f'<meta name="keywords" content="{e(KW_AR if lang == "ar" else KW_EN)}">',
        '<meta name="robots" content="index, follow, max-image-preview:large">',
        f'<link rel="canonical" href="{url(page, lang)}">',
        f'<link rel="alternate" hreflang="ar" href="{url(page, "ar")}">',
        f'<link rel="alternate" hreflang="en" href="{url(page, "en")}">',
        f'<link rel="alternate" hreflang="x-default" href="{url(page, "ar")}">',
        '<meta property="og:type" content="website">',
        f'<meta property="og:site_name" content="{NAME_EN} · {NAME_AR}">',
        f'<meta property="og:locale" content="{"ar_KW" if lang == "ar" else "en_US"}">',
        f'<meta property="og:locale:alternate" content="{"en_US" if lang == "ar" else "ar_KW"}">',
        f'<meta property="og:title" content="{e(title)}">',
        f'<meta property="og:description" content="{e(desc)}">',
        f'<meta property="og:url" content="{url(page, lang)}">',
        f'<meta property="og:image" content="{OG_IMAGE}">',
        '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
        f'<meta property="og:image:alt" content="{e(NAME_EN + " · " + NAME_AR)}">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{e(title)}">',
        f'<meta name="twitter:description" content="{e(desc)}">',
        f'<meta name="twitter:image" content="{OG_IMAGE}">',
    ]
    graph = [business(lang),
             {'@type': 'WebSite', '@id': SITE + '/#website', 'url': SITE + '/', 'name': NAME_EN, 'alternateName': NAME_AR,
              'inLanguage': ['ar', 'en'], 'publisher': {'@id': SITE + '/#business'}}]
    if page in ('covering', 'e-invitations', 'on-time'):
        graph.append(service(page, lang))
    if page == 'faq':
        graph.append(faq(doc))
    if page != 'index':
        i = 0 if lang == 'ar' else 1
        graph.append({'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': CRUMB[lang], 'item': url('index', lang)},
            {'@type': 'ListItem', 'position': 2, 'name': SHORT[page][i], 'item': url(page, lang)}]})
    ld = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    out.append(f'<script type="application/ld+json">{ld}</script>')
    return '\n'.join(out)


ROBOTS = re.compile(r'\n?<meta name="robots"[^>]*>')


def strip(doc, page):
    """remove the SEO block and older tags (build-en.py calls this before translating). Private pages keep their title."""
    doc = BLOCK.sub('', doc)
    return OLD.sub('', doc) if page in PAGES else ROBOTS.sub('', doc)


def apply(doc, page, lang):
    doc = strip(doc, page)
    return re.sub(r'(<meta name="viewport"[^>]*>)', lambda m: m.group(1) + '\n<!-- seo -->\n' + block(page, lang, doc) + '\n<!-- /seo -->', doc, count=1)


def sitemap():
    today = date.today().isoformat()
    rows = []
    for page in PAGES:
        for lang in ('ar', 'en'):
            alts = ''.join(f'\n    <xhtml:link rel="alternate" hreflang="{h}" href="{url(page, l)}"/>'
                           for h, l in (('ar', 'ar'), ('en', 'en'), ('x-default', 'ar')))
            rows.append(f'  <url>\n    <loc>{url(page, lang)}</loc>\n    <lastmod>{today}</lastmod>\n'
                        f'    <priority>{PRIORITY[page]}</priority>{alts}\n  </url>')
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + '\n'.join(rows) + '\n</urlset>\n')


def run(langs=('ar', 'en')):
    for lang in langs:
        folder = ROOT if lang == 'ar' else os.path.join(ROOT, 'en')
        for name in sorted(os.listdir(folder)):
            if not name.endswith('.html'):
                continue
            p = os.path.join(folder, name)
            s = open(p, encoding='utf-8').read()
            n = apply(s, name[:-5], lang)
            if n != s:
                open(p, 'w', encoding='utf-8').write(n)
    # invitation pages (/i/, /d/, /scan, /invitations) are private: noindex
    inv = os.path.join(ROOT, 'inv')
    for name in sorted(os.listdir(inv)):
        if name.endswith('.html'):
            p = os.path.join(inv, name)
            s = open(p, encoding='utf-8').read()
            if 'name="robots"' not in s:
                open(p, 'w', encoding='utf-8').write(re.sub(r'(<meta name="viewport"[^>]*>)', r'\1\n<meta name="robots" content="noindex, nofollow">', s, count=1))
    open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8').write(sitemap())


if __name__ == '__main__':
    run()
    print('ok: seo tags + sitemap.xml')

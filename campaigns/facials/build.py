from pathlib import Path
from email.message import EmailMessage
from email.policy import SMTP
from urllib.parse import quote
from html import escape
import shutil
from zipfile import ZipFile, ZIP_DEFLATED

folder = Path(__file__).resolve().parent
public = folder.parents[1] / 'public'
photo = 'facial-ritual.jpg'
shutil.copyfile(public / photo, folder / photo)
subject = 'Facials from S$98 at Saqina House'
preview = 'Compare four treatments, including a two-booster full facial for S$150 and a S$398 first trial of PN Nucleo Vital.'
shop = 'https://saqinahouse.com/#beauty'
def chat(text):
    return 'https://wa.me/6582187571?text=' + quote('Hi Saqina House, '+text, safe='')
offers = [
('Normal & sensitive skin','Purlés 128 Raspberry Concentrate',98,
'This session pairs raspberry concentrate with nano-needling. If your skin is sensitive, ask our team whether the technique suits you.',
'Prefer a full facial? Choose two boosters for S$150 in total.',
'could you explain the difference between the S$98 Purlés 128 session and the S$150 full facial with two boosters?'),
('Hydration & uneven tone','PN Nucleo Vital',398,
'If dryness, uneven tone or the look of fine lines is your main concern, ask about this facial with hyaluronic acid and PDRN.',
'First trial S$398 · Save S$200 on the regular S$598 session.',
'am I eligible for the S$398 PN Nucleo Vital first trial?'),
('Texture & radiance','Purlés Perfect Skin',480,
'For skin that feels rough or looks dull, this facial focuses on a softer feel and a more luminous finish.',
'','could I check availability for the S$480 Purlés Perfect Skin facial?'),
('Skincare purchase offer','Dermafloral 3-in-1',498,
'Spend S$500 on eligible skincare in one bill after discounts and get a FREE Dermafloral 3-in-1 facial with BioVita Exosome Skin Solution.',
'One session worth S$498. After purchase, contact us on WhatsApp to book your free facial.',
'I’d like to claim my free Dermafloral 3-in-1 facial after my qualifying purchase.')]
wine='#692338'
def menu():
    rows=''
    for i,(focus,name,price,desc,note,msg) in enumerate(offers,1):
        amount='FREE' if i==4 else f'S${price}'
        label='worth S$498' if i==4 else 'first trial' if i==2 else 'per session'
        link=['Compare both options','Check trial eligibility','Check availability','Claim your free facial'][i-1]
        rows+=f'''<tr><td class="pad" style="padding:26px 40px 19px;border-top:1px solid #e9d6ce">
<div style="font:bold 11px/17px Arial;letter-spacing:1.7px;color:#924256">{i:02} &nbsp; / &nbsp; {escape(focus.upper())}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td valign="top" style="padding:8px 10px 0 0"><h2 style="font:normal 27px/1.1 Georgia,serif;margin:0;color:#381922">{name}</h2></td>
<td align="right" valign="top" width="93" style="padding-top:6px;white-space:nowrap;font:26px Georgia,serif;color:{wine}">{amount}<br><span style="display:block;font:12px/18px Arial;color:#75525a">{label}</span></td></tr></table>
<p style="font:16px/24px Arial,sans-serif;margin:12px 0 10px;color:#503e40">{desc}</p>'''
        if note:
            rows+=f'<div style="background:#fbefeb;padding:12px 15px;font:bold 15px/22px Arial;color:{wine}">{note}</div>'
        rows+=f'<a style="display:inline-block;font:bold 15px/24px Arial;color:{wine};padding:11px 0" href="{chat(msg)}">{link} &nbsp;→</a></td></tr>\n'
    return rows

ask=chat('could you help me choose a facial and check appointment times?')
def render(src,web=False):
    end = '<a href="https://www.peekaa.asia/#/b/saqina-house" style="color:#692338">Book an appointment</a>' if web else 'To unsubscribe, reply to this email with “Unsubscribe”.'
    url='/#beauty' if web else shop
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{subject}</title>
<style>@media only screen and (max-width:520px){{.pad{{padding-left:21px!important;padding-right:21px!important}}h1{{font-size:36px!important}}h2{{font-size:23px!important}}}}</style></head>
<body style="margin:0;background:#efe6e1"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">{preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<!--[if mso]><table role="presentation" width="640"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#fffdf9;text-align:left">
<tr><td align="center" style="padding:21px 0 19px;font:21px Georgia,serif;letter-spacing:5px;color:{wine}">SAQINA HOUSE<div style="font:10px/18px Arial;letter-spacing:4px">SINGAPORE</div></td></tr>
<tr><td><img src="{src}" width="640" style="width:100%;height:auto;display:block" alt="A facial mask being brushed onto a cheek"></td></tr>
<tr><td class="pad" align="center" style="background:{wine};color:white;padding:32px 44px">
<div style="font:bold 11px Arial;letter-spacing:3px;color:#f6d4bc">FACIAL TREATMENTS</div>
<h1 style="font:normal 44px/1.1 Georgia,serif;margin:12px 0">A little time <i>for you</i></h1>
<div style="font:16px/24px Arial;color:#fff5ed">Explore four facials from S$98. Choose by skin concern or ask us which treatment fits your routine.</div></td></tr>
{menu()}
<tr><td align="center" class="pad" style="padding:30px 40px;background:#f6e5dd;color:#441929">
<div style="font:29px Georgia,serif">Which facial suits you?</div>
<p style="margin:10px 0 18px;font:16px/23px Arial">Tell us what you’d like to focus on and when you’d like to visit. We’ll help you choose and check available times.</p>
<table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td bgcolor="{wine}" style="border-radius:4px;text-align:center"><a href="{ask}" style="display:block;padding:0 23px;font:bold 16px/50px Arial;color:white;text-decoration:none">Chat on WhatsApp &nbsp; →</a></td></tr></table>
<div style="font:14px/22px Arial;margin-top:14px">+65 8218 7571 &nbsp; · &nbsp; <a href="{url}" style="color:{wine}">Shop skincare</a></div></td></tr>
<tr><td align="center" style="padding:20px 18px;font:13px/21px Arial;color:#684e50">Saqina House &nbsp; · &nbsp; Singapore &nbsp; · &nbsp; Prices in SGD<br>{end}</td></tr></table>
<!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>'''

(folder/'email.html').write_text(render(photo))
plain=subject+'\n\n'+'\n\n'.join(f'{name} — '+('FREE, worth S$498' if price==498 else f'S${price} '+('first trial' if price==398 else 'per session'))+f'\n{focus}. {desc} {note}\n{chat(msg)}' for focus,name,price,desc,note,msg in offers)+f'\n\nWhatsApp +65 8218 7571\n{ask}\nShop skincare {shop}\nSaqina House · Singapore\nTo unsubscribe, reply with “Unsubscribe”.'
email=EmailMessage(policy=SMTP)
email['Subject']=subject
email['X-Unsent']='1'
email.set_content(plain)
email.add_alternative(render('cid:facial@saqinahouse.com'),subtype='html')
email.get_payload()[1].add_related((folder/photo).read_bytes(),maintype='image',subtype='jpeg',cid='<facial@saqinahouse.com>',disposition='inline')
(folder/'Saqina-Facials.eml').write_bytes(email.as_bytes())

with ZipFile(folder/'Saqina-Facials-HTML.zip','w',compression=ZIP_DEFLATED) as archive:
    for file in ('email.html',photo):
        archive.write(folder/file,file)

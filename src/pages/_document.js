import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* Tungi mavzu: saqlangan tanlov sahifa chizilishidan oldin qo'llanadi (oq "miltillash" bo'lmasin).
            Kalit — hooks/useTheme.js dagi THEME_KEY bilan bir xil. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("site-theme")==="dark")document.documentElement.classList.add("theme-dark")}catch(e){}`,
          }}
        />
        <link
          rel="preconnect"
          href="https://fonts.googleapis.com"
          crossOrigin="true"
        />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="true"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@300;400;500;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
          crossOrigin="true"
        />
        <script
          type="text/javascript"
          dangerouslySetInnerHTML={{
            __html: `
                (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
                m[i].l=1*new Date();
                for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
                k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
                (window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");

                ym(95935773, "init", {
                  clickmap:true,
                  trackLinks:true,
                  accurateTrackBounce:true,
                  webvisor:true,
                  ecommerce:"dataLayer"
                });
              `,
          }}
        />
        {/* Возможно, вы также захотите добавить тег <noscript> */}
        <noscript>
          <div>
            <img
              src="https://mc.yandex.ru/watch/95935773"
              style={{ position: "absolute", left: "-9999px" }}
              alt=""
            />
          </div>
        </noscript>
      </Head>
      <body className={"overflow-x-hidden"}>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}

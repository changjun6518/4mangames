// 카톡 등 앱 안의 브라우저로 링크를 열면 외부 브라우저(크롬/사파리)로 다시 열기.
// 앱 내 브라우저는 소리, 전체화면, 웹소켓 재접속이 불안정해서 게임에 맞지 않음.
// ?stay=1 을 붙이면 넘기지 않음 (문제 생길 때 탈출구).

const ua = navigator.userAgent;
const isAndroid = /Android/i.test(ua);
const isIOS = /iPhone|iPad|iPod/i.test(ua);
const isKakao = /KAKAOTALK/i.test(ua);
// 흔한 앱 내 브라우저들 (안드로이드 WebView 표시 'wv' 포함)
const isOtherInApp = /Instagram|FBAN|FBAV|Line\/|NAVER\(inapp|DaumApps|everytimeApp|; wv\)/i.test(ua);

/** 외부 브라우저로 넘겼으면 true (이후 앱 초기화 중단) */
export function redirectOutOfInAppBrowser(): boolean {
  if (new URLSearchParams(location.search).has("stay")) return false;
  const url = location.href;

  if (isKakao) {
    // 카톡 전용: 기본 브라우저로 열기 (안드로이드/아이폰 모두)
    location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(url);
    showGuide(true);
    return true;
  }
  if (isOtherInApp && isAndroid) {
    // 안드로이드: 크롬으로 열기
    const noScheme = url.replace(/^https?:\/\//, "");
    const scheme = location.protocol.replace(":", "");
    location.href = `intent://${noScheme}#Intent;scheme=${scheme};package=com.android.chrome;end`;
    showGuide(true);
    return true;
  }
  if (isOtherInApp && isIOS) {
    // 아이폰 다른 앱: 자동으로 못 넘기니 안내
    showGuide(false);
    return true;
  }
  return false;
}

function showGuide(auto: boolean) {
  const show = () => {
    const el = document.createElement("div");
    el.className = "inapp-guide";
    el.innerHTML = `
      <div class="panel center">
        <h2>브라우저에서 열어 주세요</h2>
        <p>${
          auto
            ? "크롬(또는 사파리)으로 넘어가는 중이에요. 안 넘어가면 아래 버튼으로 주소를 복사해서 브라우저에 붙여 넣어 주세요."
            : "오른쪽 위 메뉴(… 또는 공유)에서 <b>Safari로 열기</b>를 눌러 주세요. 또는 주소를 복사해서 브라우저에 붙여 넣어도 돼요."
        }</p>
        <button class="primary big" id="inapp-copy">주소 복사</button>
        <a class="link" href="${location.pathname}?stay=1">그냥 여기서 할게요</a>
      </div>`;
    document.body.appendChild(el);
    document.getElementById("inapp-copy")!.addEventListener("click", async () => {
      const url = location.href.split("?")[0];
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        const t = document.createElement("textarea");
        t.value = url;
        document.body.appendChild(t);
        t.select();
        document.execCommand("copy");
        t.remove();
      }
      (document.getElementById("inapp-copy") as HTMLButtonElement).textContent = "복사했어요!";
    });
  };
  if (document.body) show();
  else document.addEventListener("DOMContentLoaded", show);
}

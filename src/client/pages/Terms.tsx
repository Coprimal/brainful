import { addMessages, useT } from "../i18n";
import { TabTitle } from "../ui/TabTitle";
import "./prose.css";

// The rules for players. A change to what a player may do, to what happens to
// published levels or to how an account ends changes this page and its date.
addMessages({
  en: {
    "terms.title": "Terms",
    "terms.updated": "Last updated: December 27, 2026",
    "terms.lead":
      "These are the rules for using Brainful, a puzzle site made by Coprimal. By playing or signing in you agree to them.",
    "terms.play": "Playing",
    "terms.play.free":
      "Brainful is free and has no ads. Stars cannot be bought with money, and stars, badges and themes are worth nothing outside the game.",
    "terms.play.account":
      "You can play as a guest or sign in. What happens in your account is up to you, so keep your way of signing in safe.",
    "terms.play.child":
      "If you are a child, ask a parent or guardian before you sign in.",
    "terms.fair": "Playing fair",
    "terms.fair.cheat":
      "Play yourself. Do not use programs, more than one account or tricks to get stars, times or places on the leaderboards that you did not earn.",
    "terms.fair.site":
      "Do not overload or attack the site, and do not try to get into another player's account or data.",
    "terms.fair.act":
      "We may remove results that were not earned fairly, and close an account that breaks these rules.",
    "terms.yours": "What you add",
    "terms.yours.own":
      "The levels you create, your nickname and your picture stay yours.",
    "terms.yours.use":
      "When you publish a level, you allow Brainful to show it and everyone to play it, for free. You can take it down as long as you have your account. If you delete your account first, the level stays playable without your name.",
    "terms.yours.rules":
      "Nicknames, level titles and pictures must not be offensive, hateful, sexual or against the law. Do not publish someone else's work as yours, and do not put personal data of other people into them.",
    "terms.yours.reports":
      "Players can report a level. We look at reports and may remove a level, a nickname or a picture that breaks these rules.",
    "terms.ours": "What is ours",
    "terms.ours.site":
      "The name Brainful, the design, the puzzles and the levels we made belong to Coprimal. You may play them here, and share links and pictures of your results.",
    "terms.ours.code":
      "The code of Brainful is open source under the MIT license. That license says what you may do with the code.",
    "terms.iq": "The IQ test",
    "terms.iq.text":
      "Brainful made its score up itself. It follows no standard, is not a real IQ and is no medical or psychological advice. Take it only as a fun guide.",
    "terms.service": "No promises",
    "terms.service.asis":
      "Brainful is offered as it is. It can change, have mistakes or be out of reach for a while.",
    "terms.service.change":
      "We may change or remove puzzles and levels, and how hard a level counts. Progress can be lost through a mistake, though we work to prevent that.",
    "terms.service.liable":
      "As far as the law allows, Coprimal is not liable for harm that comes from using Brainful.",
    "terms.end": "Leaving",
    "terms.end.text":
      "You can stop at any time and delete your account yourself, in Settings under Security.",
    "terms.changes": "Changes to these terms",
    "terms.changes.text":
      "We may change these terms. The date below says when they were last changed. If you keep using Brainful after a change, you agree to the new terms.",
    "terms.privacyLink": "What we store, and what we do not",
    "terms.contact": "Questions:",
  },
  vi: {
    "terms.title": "Điều khoản",
    "terms.updated": "Cập nhật lần cuối: 27/12/2026",
    "terms.lead":
      "Đây là các quy định khi dùng Brainful, trang câu đố do Coprimal làm ra. Khi chơi hoặc đăng nhập, bạn đồng ý với các quy định này.",
    "terms.play": "Khi chơi",
    "terms.play.free":
      "Brainful miễn phí và không có quảng cáo. Sao không mua được bằng tiền; sao, huy hiệu và giao diện không có giá trị gì bên ngoài trò chơi.",
    "terms.play.account":
      "Bạn có thể chơi với tư cách khách hoặc đăng nhập. Bạn chịu trách nhiệm về những gì diễn ra trong tài khoản của bạn, nên hãy giữ an toàn cách đăng nhập.",
    "terms.play.child":
      "Nếu bạn là trẻ em, hãy hỏi cha mẹ hoặc người giám hộ trước khi đăng nhập.",
    "terms.fair": "Chơi công bằng",
    "terms.fair.cheat":
      "Hãy tự chơi. Không dùng chương trình, nhiều tài khoản hay mẹo để có sao, thời gian hoặc thứ hạng trên bảng xếp hạng mà bạn không tự giành được.",
    "terms.fair.site":
      "Không làm quá tải hay tấn công trang, và không tìm cách vào tài khoản hoặc dữ liệu của người chơi khác.",
    "terms.fair.act":
      "Chúng tôi có thể xóa các kết quả không giành được một cách công bằng và đóng tài khoản vi phạm các quy định này.",
    "terms.yours": "Những gì bạn đưa lên",
    "terms.yours.own":
      "Các màn bạn tạo, biệt danh và ảnh của bạn vẫn là của bạn.",
    "terms.yours.use":
      "Khi đăng một màn, bạn cho phép Brainful hiển thị màn đó và cho phép mọi người chơi miễn phí. Bạn có thể gỡ màn chừng nào còn tài khoản. Nếu bạn xóa tài khoản trước, màn vẫn chơi được nhưng không còn tên bạn.",
    "terms.yours.rules":
      "Biệt danh, tên màn và ảnh không được mang tính xúc phạm, thù ghét, khiêu dâm hoặc trái pháp luật. Không đăng sản phẩm của người khác như của bạn, và không đưa dữ liệu cá nhân của người khác vào đó.",
    "terms.yours.reports":
      "Người chơi có thể báo cáo một màn. Chúng tôi xem các báo cáo và có thể gỡ màn, biệt danh hoặc ảnh vi phạm các quy định này.",
    "terms.ours": "Những gì của chúng tôi",
    "terms.ours.site":
      "Tên Brainful, thiết kế, các câu đố và các màn do chúng tôi làm thuộc về Coprimal. Bạn được chơi chúng tại đây, và chia sẻ đường link cùng hình ảnh kết quả của bạn.",
    "terms.ours.code":
      "Mã nguồn của Brainful là mã nguồn mở theo giấy phép MIT. Giấy phép đó cho biết bạn được làm gì với mã nguồn.",
    "terms.iq": "Bài kiểm tra IQ",
    "terms.iq.text":
      "Điểm số do Brainful tự đặt ra. Nó không theo chuẩn nào, không phải IQ thật và không phải lời khuyên y tế hay tâm lý. Hãy xem nó như một gợi ý cho vui.",
    "terms.service": "Không cam kết",
    "terms.service.asis":
      "Brainful được cung cấp đúng như hiện có. Trang có thể thay đổi, có lỗi hoặc tạm thời không vào được.",
    "terms.service.change":
      "Chúng tôi có thể thay đổi hoặc gỡ câu đố và màn chơi, cũng như cách tính độ khó của một màn. Tiến độ có thể mất do lỗi, dù chúng tôi cố gắng để điều đó không xảy ra.",
    "terms.service.liable":
      "Trong phạm vi pháp luật cho phép, Coprimal không chịu trách nhiệm về thiệt hại phát sinh từ việc dùng Brainful.",
    "terms.end": "Khi bạn rời đi",
    "terms.end.text":
      "Bạn có thể ngừng bất cứ lúc nào và tự xóa tài khoản trong Cài đặt, phần Bảo mật.",
    "terms.changes": "Thay đổi điều khoản",
    "terms.changes.text":
      "Chúng tôi có thể thay đổi các điều khoản này. Ngày bên dưới cho biết lần thay đổi gần nhất. Nếu bạn tiếp tục dùng Brainful sau khi có thay đổi, bạn đồng ý với điều khoản mới.",
    "terms.privacyLink": "Chúng tôi lưu gì và không lưu gì",
    "terms.contact": "Câu hỏi:",
  },
});

const PARTS: [part: string, points: string[]][] = [
  ["play", ["free", "account", "child"]],
  ["fair", ["cheat", "site", "act"]],
  ["yours", ["own", "use", "rules", "reports"]],
  ["ours", ["site", "code"]],
  ["iq", ["text"]],
  ["service", ["asis", "change", "liable"]],
  ["end", ["text"]],
  ["changes", ["text"]],
];

/** /terms: the rules for players, and what happens to what they publish. */
export function Terms() {
  const t = useT();
  return (
    <article class="page-body prose">
      <TabTitle text={t("terms.title")} />
      <h1 class="page-title">{t("terms.title")}</h1>
      <p>{t("terms.lead")}</p>
      {PARTS.map(([part, points]) => (
        <section key={part} class="prose__part">
          <h2 class="section-title">{t(`terms.${part}`)}</h2>
          {points.length === 1 ? (
            <p>{t(`terms.${part}.${points[0]}`)}</p>
          ) : (
            <ul>
              {points.map((point) => (
                <li key={point}>{t(`terms.${part}.${point}`)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p>
        <a href="/privacy">{t("terms.privacyLink")}</a>
      </p>
      <p>
        {t("terms.contact")}{" "}
        <a href="mailto:contact@coprimal.dev">contact@coprimal.dev</a>
      </p>
      <p class="note">{t("terms.updated")}</p>
    </article>
  );
}

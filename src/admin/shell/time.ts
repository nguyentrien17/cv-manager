import { useEffect, useState } from "react";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const date = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });

/** "21:33 ngày 29/12/2026" */
export function exactTime(at: number): string {
  return `${clock.format(at)} ngày ${date.format(at)}`;
}

function calendarDays(from: number, to: number): number {
  const midnight = (at: number) => {
    const day = new Date(at);
    return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
  };
  return Math.round((midnight(to) - midnight(from)) / DAY);
}

/** Cụm từ ghép được sau động từ: "vừa xong", "5 phút trước", "hôm qua lúc 14:05", "ngày 12/03/2026". */
export function relativeTime(at: number, now: number): string {
  const elapsed = now - at;
  if (elapsed < MINUTE) return "vừa xong";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} phút trước`;
  const days = calendarDays(at, now);
  // Sửa lúc 23 giờ, xem lại lúc 1 giờ sáng: "2 giờ trước" dễ hiểu hơn "hôm qua".
  if (days === 0 || elapsed < 6 * HOUR) return `${Math.floor(elapsed / HOUR)} giờ trước`;
  if (days === 1) return `hôm qua lúc ${clock.format(at)}`;
  if (days < 7) return `${days} ngày trước`;
  return `ngày ${date.format(at)}`;
}

/** Giờ hiện tại, tự cập nhật mỗi phút để các mốc "5 phút trước" không bị cũ. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** "45 giây", "2 phút 5 giây" */
export function formatWait(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes > 0 && `${minutes} phút`, (rest > 0 || minutes === 0) && `${rest} giây`].filter(Boolean).join(" ");
}

/** Đếm ngược theo đồng hồ thật, nên vẫn đúng khi thẻ trình duyệt bị cho ngủ giữa chừng. */
export function useCountdown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) setUntil(0);
    }, 250);
    return () => clearInterval(timer);
  }, [until]);
  return {
    secondsLeft: until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0,
    start: (seconds: number) => {
      const from = Date.now();
      setNow(from);
      setUntil(from + seconds * 1000);
    },
  };
}

/** 프로필 아이콘과 말풍선. */
export default function Talk({ children, small }: { children: React.ReactNode; small?: boolean }) {
  const size = small ? 34 : 52;
  return <div className={small ? 'talk mini' : 'talk'}><img src="/profile.png" width={size} height={size} alt="" /><p>{children}</p></div>;
}

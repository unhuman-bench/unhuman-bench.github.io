import logoUrl from "../icons/unhuman-icon-512.png";

export function SiteBrand({ name }: { name: string }) {
  return <a className="site-brand" href="./">
    <img className="site-logo" src={logoUrl} alt="" width="48" height="48" />
    <span>{name}</span>
  </a>;
}

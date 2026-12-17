import type { CompanyCatalogEntry } from "./company-browser-types";
import { useJson } from "./useJson";
import "./company-catalog.css";

export function CompanyList({ versionId, companies }: { versionId: string; companies: CompanyCatalogEntry[] }) {
  return <section className="card browse-catalog">
    <div className="card-head"><h2>Companies</h2></div>
    <div className="table-wrap"><table aria-label="Benchmark companies">
      <thead><tr><th scope="col">Company</th><th scope="col">Family</th><th scope="col">Episodes</th><th scope="col">Files</th><th scope="col">Runs</th></tr></thead>
      <tbody>{companies.map((company) => <tr key={company.id}>
        <td><a href={`./companies.html?${new URLSearchParams({ version: versionId, company: company.id })}`}>{company.id}</a><span className="browse-description">{company.name}</span></td>
        <td>{company.family ?? "—"}</td><td>{company.episodes}</td><td>{company.files}</td><td>{company.runs}</td>
      </tr>)}</tbody>
    </table></div>
    {companies.length === 0 && <p className="browse-catalog-status">No companies have been published for this version.</p>}
  </section>;
}

export default function CompanyCatalog({ versionId }: { versionId: string }) {
  const catalog = useJson<CompanyCatalogEntry[]>(`./company-files/${encodeURIComponent(versionId)}/catalog.json`);
  if (catalog.error) return <p className="browse-catalog-status" role="alert">{catalog.error}</p>;
  if (!catalog.data) return <p className="browse-catalog-status" role="status">Loading companies…</p>;
  return <CompanyList versionId={versionId} companies={catalog.data} />;
}

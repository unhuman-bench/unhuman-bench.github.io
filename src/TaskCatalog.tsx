import type { TaskSummary } from "./task-browser-types";
import { useJson } from "./useJson";
import "./task-catalog.css";

export function TaskList({ versionId, tasks }: { versionId: string; tasks: TaskSummary[] }) {
  return <section className="card task-catalog">
    <div className="card-head"><h2>Companies</h2></div>
    <div className="table-wrap"><table aria-label="Benchmark tasks">
      <thead><tr><th scope="col">Task</th><th scope="col">Family</th><th scope="col">Episodes</th><th scope="col">Files</th><th scope="col">Runs</th></tr></thead>
      <tbody>{tasks.map((task) => <tr key={task.id}>
        <td><a href={`./tasks.html?${new URLSearchParams({ version: versionId, task: task.id })}`}>{task.id}</a><span className="task-description">{task.name}</span></td>
        <td>{task.family ?? "—"}</td><td>{task.episodes}</td><td>{task.files}</td><td>{task.runs}</td>
      </tr>)}</tbody>
    </table></div>
    {tasks.length === 0 && <p className="task-catalog-status">No tasks have been published for this version.</p>}
  </section>;
}

export default function TaskCatalog({ versionId }: { versionId: string }) {
  const catalog = useJson<TaskSummary[]>(`./tasks/${encodeURIComponent(versionId)}/catalog.json`);
  if (catalog.error) return <p className="task-catalog-status" role="alert">{catalog.error}</p>;
  if (!catalog.data) return <p className="task-catalog-status" role="status">Loading tasks…</p>;
  return <TaskList versionId={versionId} tasks={catalog.data} />;
}

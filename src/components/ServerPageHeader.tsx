import { publicUrl } from "@/lib/public-path";
import { GitHubRepoStarButton } from "./GitHubRepoStarButton";
import { ThemeToggle } from "./ThemeToggle";

export function ServerPageHeader() {
  return (
    <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 px-4 pb-2 pt-6 sm:px-6 lg:px-8">
      <a
        href={publicUrl("/")}
        className="text-sm font-medium text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
      >
        ← Back to directory
      </a>
      <div className="flex items-center gap-3">
        <GitHubRepoStarButton />
        <ThemeToggle />
      </div>
    </div>
  );
}

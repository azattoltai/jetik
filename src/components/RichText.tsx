/** Сұрақ мәтінін көрсету. Мәтінді тек әкімші енгізеді (RLS), сондықтан HTML (sup, sub, table, b) рұқсат етілген. */
export function RichText({ html, className = '' }: { html: string; className?: string }) {
  return <span className={`rich ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

import { Button } from "@/components/ui/button"
import { setLanguage, useTranslation } from "@/lib/i18n"

export function SiteFooter() {
  const { t, language } = useTranslation()
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
        <p>{t("footer.about")}</p>
        <p>{t("footer.hours", { from: "9:00", to: "21:00" })}</p>
        <Button variant="outline" size="sm" onClick={() => setLanguage(language === "ru" ? "en" : "ru")}>
          {t("footer.language")}
        </Button>
      </div>
    </footer>
  )
}

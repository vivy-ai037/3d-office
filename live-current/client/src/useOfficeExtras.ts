import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

// Independent channels. Palette edits and visitor beats never reload geometry.
export function useOfficeExtras() {
  const theme=useQuery({queryKey:["office-theme"],queryFn:()=>api.readTheme({}),refetchInterval:60000});
  const visitors=useQuery({queryKey:["office-visitors"],queryFn:()=>api.listVisitors({}),refetchInterval:15000});
  useEffect(()=>{
    if(theme.data?.theme) window.dispatchEvent(new CustomEvent("office-palette",{detail:theme.data.theme}));
  },[theme.data]);
  useEffect(()=>{
    if(visitors.data) window.dispatchEvent(new CustomEvent("office-guests",{detail:visitors.data.players}));
  },[visitors.data]);
}

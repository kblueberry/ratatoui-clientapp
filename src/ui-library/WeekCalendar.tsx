import { Grid } from "@mui/material";
import WeekDay from "./WeekDay";

export default function WeekCalendar() {
  return <Grid container>
    {Array.from(Array(21)).map((_, index) => (
        <Grid xs={4} key={index}>
          <WeekDay></WeekDay>
        </Grid>
    ))}
  </Grid>
}
import { Grid } from "@mui/material";
import WeekDay from "./WeekDay";
import MealType from "./MealType";

export default function WeekCalendar() {
  return <div className="w-50 p-4 mx-auto">
    <MealType></MealType>
    <Grid container>
      {Array.from(Array(21)).map((_, index) => (
          <Grid xs={4} key={index}>
            <WeekDay></WeekDay>
          </Grid>
      ))}
    </Grid>
  </div>
}
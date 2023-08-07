import { Grid } from "@mui/material";
import CalendarCell, { WeekDayAddButton } from "./CalendarCell";
import MealType from "./MealType";
import styled from "styled-components";
import WeekDayLabel from "./WeekDayLabel";
import { useState } from "react";

export const NonBorderedCell = styled(CalendarCell)`
  border: none;
  justify-content: center;
`;

export default function MealCalendar() {
  const [days] = useState(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);

  return (
    <div className="p-4 mx-auto">
      <div>
        <MealType></MealType>
        <Grid container>
          {Array.from(Array(28)).map((_, index) => {
            if (index === 0 || index % 4 === 0) {
              const dayNameToRender = days.shift() || "";
              return (
                <Grid item xs={2} key={index}>
                  <NonBorderedCell>
                    <WeekDayLabel name={dayNameToRender} />
                  </NonBorderedCell>
                </Grid>
              );
            }
            return (
              <Grid item xs={3} key={index}>
                <CalendarCell>
                  <WeekDayAddButton />
                </CalendarCell>
              </Grid>
            );
          })}
        </Grid>
      </div>
    </div>
  );
}
